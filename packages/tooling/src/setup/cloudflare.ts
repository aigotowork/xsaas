/** @aiPurpose Inspect and provision project resources while leaving configuration writes to setup. */
import { parseWranglerConfig } from "../utils/parse-wrangler.mjs";
import type { SetupChanges, SetupProviderInput, SetupQueryDatabase, SetupTarget } from "./contracts.ts";
import { administratorDatabaseError, diagnoseAdministratorFailure } from "./admin-diagnostics.ts";
import { setupFinding, type SetupFinding } from "./report.ts";
import { createClient, listResources, isApiFailure, blockerFinding, describeBlocker, type Client } from "./cloudflare/client.ts";
import type { CloudflareInspection, Resource, SetupQueryResult, Snapshot, WranglerConfig, Zone } from "./cloudflare/model.ts";
import { inspectResource, resourceDefinitions, patchProject, patchResource, getResourceCheckActions, readConfigValue } from "./cloudflare/resources.ts";
import { inspectTurnstile, inspectEmail, inspectImages, getTurnstileCheckActions, applyTurnstile, applyEmail } from "./cloudflare/services.ts";
import { selectSetupTurnstile } from "./configuration.ts";

const snapshots = new WeakMap<CloudflareInspection, Snapshot>();

/**
 * @aiPurpose Resolve the authenticated production zone and inspect exact project resources without writes.
 * @aiUsage Pass resolved setup inputs; keep this inspection in memory for applyCloudflare.
 */
export async function inspectCloudflare(input: SetupProviderInput): Promise<CloudflareInspection> {
  const inspection: CloudflareInspection = { messages: [], manualActions: [], checkActions: [], findings: [] };
  const config: WranglerConfig = parseWranglerConfig();
  const turnstile = selectSetupTurnstile({ environment: input.env, vars: config.vars });
  if (!turnstile) {
    inspection.messages.push("Turnstile preparation is explicitly disabled; no widget access or creation is selected.");
  }
  const token = await getToken(input);
  if (!token) {
    inspection.administratorCode = "database-permission";
    inspection.findings.push(setupFinding({ code: "cloudflare.auth", kind: "manual" }));
    inspection.manualActions.push("Cloudflare authentication is unavailable. Set CLOUDFLARE_API_TOKEN or run pnpm exec wrangler login, then retry setup.");
    return inspection;
  }

  const client = createClient(token);
  let zone: Zone;
  try {
    zone = await resolveZone({ client, input });
  } catch (error) {
    if (!isApiFailure(error)) {
      throw error;
    }
    inspection.administratorCode = diagnoseAdministratorFailure(error);
    inspection.manualActions.push(describeBlocker({ product: "Production zone lookup", error, permission: "Zone Read" }));
    inspection.findings.push(blockerFinding({ product: "Production zone lookup", error, permission: "Zone Read" }));
    return inspection;
  }

  inspection.accountId = zone.account.id;
  inspection.zoneId = zone.id;
  inspection.messages.push(`Cloudflare target: ${input.target.hostname}, zone ${zone.name} (${zone.id}), account ${zone.account.id}.`);
  const accountPath = `/accounts/${zone.account.id}`;
  const resources = resourceDefinitions({ accountPath, projectName: input.target.projectName, config });
  const snapshot: Snapshot = { client, config, target: { ...input.target }, zone, resources };
  snapshots.set(inspection, snapshot);
  const sharedListings = new Map<string, Promise<Resource[]>>();
  await Promise.all(resources.map((resource) => inspectResource({ snapshot, inspection, resource, sharedListings })));
  await Promise.all([
    ...(turnstile ? [inspectTurnstile({ snapshot, inspection, input })] : []),
    ...(config.send_email?.some((binding) => binding.name === "EMAIL") ? [inspectEmail({ snapshot, inspection })] : []),
  ]);
  if (config.images?.binding === "IMAGES") {
    await inspectImages({ snapshot, inspection });
  }
  inspection.checkActions = getCheckActions({ snapshot, input, findings: inspection.findings });
  return inspection;
}

/**
 * @aiPurpose Create only inspected missing resources and return configuration changes, retaining partial successes.
 * @aiUsage Call after setup confirms the target; this does not deploy, attach domains, or write local files.
 */
export async function applyCloudflare({ inspection, ...input }: SetupProviderInput & { inspection: CloudflareInspection }): Promise<SetupChanges> {
  const changes: SetupChanges = { wrangler: [], env: {}, messages: [], manualActions: [...inspection.manualActions], findings: inspection.findings.filter((finding) => finding.kind !== "automatic") };
  const snapshot = snapshots.get(inspection);
  if (!snapshot) {
    return changes;
  }
  if (Object.entries(snapshot.target).some(([key, value]) => input.target[key as keyof SetupTarget] !== value)) {
    throw new Error("Cloudflare setup target changed after inspection. Inspect the new target before applying.");
  }
  const config = structuredClone(snapshot.config);
  patchProject({ config, changes, snapshot });
  for (const resource of snapshot.resources) {
    if (!resource.inspected) {
      continue;
    }
    try {
      if (!resource.existing) {
        const created = await snapshot.client<Resource>({ path: resource.path, method: "POST", body: { [resource.nameField]: resource.name }, jurisdiction: resource.jurisdiction });
        resource.existing = created.result;
        changes.messages.push(`Created ${resource.label} ${resource.name}.`);
      }
      patchResource({ config, changes, resource, snapshot });
    } catch (error) {
      resource.inspected = false;
      changes.manualActions.push(describeBlocker({ product: `${resource.label} ${resource.name}`, error, permission: resource.permission }));
      changes.findings?.push(blockerFinding({ product: `${resource.label} ${resource.name}`, error, permission: resource.permission }));
    }
  }
  await applyTurnstile({ snapshot, input, changes });
  await applyEmail({ snapshot, changes });
  if (snapshot.resources.some((resource) => resource.kind !== "worker" && (!resource.inspected || !resource.existing))) {
    changes.wrangler = [];
    changes.messages.push("Wrangler configuration changes withheld until all selected storage and Queue bindings are resolved. Successfully created resources will be reused on the next inspection.");
  }
  changes.findings?.push(setupFinding({ code: changes.wrangler.length ? "cloudflare.applied" : "cloudflare.partial", kind: changes.wrangler.length ? "automatic" : "notice", status: changes.wrangler.length ? "complete" : "info" }));
  return changes;
}

export function createSetupDatabase({ inspection }: { inspection: CloudflareInspection }): SetupQueryDatabase {
  return async function queryDatabase(queries) {
    const { snapshot, id } = verifiedSetupDatabase(inspection);
    if (queries.length === 0) {
      return [];
    }
    try {
      // The REST batch envelope keeps bound values private and related statements atomic.
      const response = await snapshot.client<SetupQueryResult[]>({ path: `/accounts/${snapshot.zone.account.id}/d1/database/${encodeURIComponent(id)}/query`, method: "POST", body: { batch: queries } });
      if (!Array.isArray(response.result) || response.result.length !== queries.length) {
        throw administratorDatabaseError("result-shape");
      }
      for (const result of response.result) {
        if (result?.success !== true) {
          throw administratorDatabaseError(diagnoseAdministratorFailure({ message: result?.error ?? "invalid query batch" }));
        }
        if (!Array.isArray(result.results)) {
          throw administratorDatabaseError("result-shape");
        }
      }
      return response.result.map((result) => ({ results: result.results }));
    } catch (error) {
      throw administratorDatabaseError(diagnoseAdministratorFailure(error));
    }
  };
}

function verifiedSetupDatabase(inspection: CloudflareInspection): { snapshot: Snapshot; id: string } {
  const snapshot = snapshots.get(inspection);
  const resource = snapshot?.resources.find((candidate) => candidate.kind === "d1");
  const id = resource?.existing?.uuid;
  if (!snapshot || typeof id !== "string" || !resource?.inspected) {
    const code = inspection.administratorCode ?? resource?.administratorCode ?? "database-unavailable";
    throw administratorDatabaseError(code);
  }
  return { snapshot, id };
}

async function getToken({ env, run }: SetupProviderInput): Promise<string | undefined> {
  if (env.CLOUDFLARE_API_TOKEN?.trim()) {
    return env.CLOUDFLARE_API_TOKEN.trim();
  }
  try {
    const result = await run({ command: "pnpm", args: ["exec", "wrangler", "auth", "token", "--json"], env: { ...env, WRANGLER_SEND_METRICS: "false", WRANGLER_LOG: "error" } });
    if (result.code !== 0) {
      return undefined;
    }
    const credentials: { type?: string; token?: string } = JSON.parse(result.stdout);
    return (credentials.type === "oauth" || credentials.type === "api_token") && typeof credentials.token === "string" && credentials.token.trim() ? credentials.token.trim() : undefined;
  } catch {
    return undefined;
  }
}

async function resolveZone({ client, input }: { client: Client; input: SetupProviderInput }): Promise<Zone> {
  const zones = await listResources<Zone>({ client, path: "/zones" });
  const zone = selectZone({ zones, hostname: input.target.hostname });
  if (input.env.CLOUDFLARE_ACCOUNT_ID && input.env.CLOUDFLARE_ACCOUNT_ID !== zone.account.id) {
    throw new Error("CLOUDFLARE_ACCOUNT_ID does not match the account owning the production hostname. Correct the target or credentials before setup.");
  }
  if (input.env.CLOUDFLARE_ZONE_ID && input.env.CLOUDFLARE_ZONE_ID !== zone.id) {
    throw new Error("CLOUDFLARE_ZONE_ID does not match the production hostname's selected zone. Correct the target or zone before setup.");
  }
  return zone;
}

function selectZone({ zones, hostname }: { zones: Zone[]; hostname: string }): Zone {
  const matches = zones.filter((candidate) => hostname === candidate.name || hostname.endsWith(`.${candidate.name}`));
  matches.sort((a, b) => b.name.length - a.name.length);
  const zone = matches[0];
  if (!zone?.account?.id) {
    throw new Error("No authenticated Cloudflare zone contains the target hostname. Grant Zone Read for its account and retry.");
  }
  if (matches[1]?.name === zone.name && matches[1].account.id !== zone.account.id) {
    throw new Error("The production zone is ambiguous across accounts. Scope Cloudflare credentials to the intended account.");
  }
  return zone;
}

function getCheckActions({ snapshot, input, findings }: { snapshot: Snapshot; input: SetupProviderInput; findings: SetupFinding[] }): string[] {
  const actions: string[] = [];
  const expected: SetupChanges = { wrangler: [], env: {}, messages: [], manualActions: [] };
  const config = structuredClone(snapshot.config);
  patchProject({ config, changes: expected, snapshot });
  actions.push(...getResourceCheckActions({ snapshot, config, expected, findings }));
  for (const resource of snapshot.resources.filter((resource) => resource.inspected && !resource.existing)) {
    findings.push(setupFinding({ code: "cloudflare.resource", kind: "automatic", args: { product: resource.kind, name: resource.name } }));
  }
  const paths = expected.wrangler.filter((update) => JSON.stringify(readConfigValue({ config: snapshot.config, path: update.path })) !== JSON.stringify(update.value)).map((update) => update.path.join("."));
  if (paths.length) {
    findings.push(setupFinding({ code: "cloudflare.bindings", kind: "automatic", args: { names: paths.join(", ") } }));
    if (paths.includes("vars.CLOUDFLARE_QUEUE_IDS")) {
      findings.push(setupFinding({ code: "queue.metadata", kind: "automatic" }));
    }
    actions.push(`Update wrangler.jsonc project configuration: ${paths.join(", ")}.`);
  }
  const turnstileActions = getTurnstileCheckActions({ snapshot, input });
  actions.push(...turnstileActions);
  if (turnstileActions.length) {
    findings.push(setupFinding({ code: "turnstile.prepare", kind: "automatic" }));
  }
  if (snapshot.emailInspected && !snapshot.email?.enabled) {
    findings.push(setupFinding({ code: "email.prepare", kind: "automatic", args: { hostname: snapshot.target.hostname } }));
    actions.push(`${snapshot.email ? "Enable" : "Create"} Email Sending notifications.${snapshot.target.hostname} on the production zone and verify its authentication DNS.`);
  }
  return actions;
}
