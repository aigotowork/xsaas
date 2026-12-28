/** @aiPurpose Inspect named project resources and share configuration patches between preview and apply. */
import type { CloudflareQueueIdentity } from "@xsaas/saas-server/modules/external-resources/index.ts";
import { diagnoseAdministratorFailure } from "../admin-diagnostics.ts";
import type { ConfigUpdate, SetupChanges, SetupTarget } from "../contracts.ts";
import { setupFinding, type SetupFinding } from "../report.ts";
import { PAGE_SIZE, blockerFinding, describeBlocker, listResources } from "./client.ts";
import type { CloudflareInspection, DomainRoute, Resource, ResourceDefinition, Snapshot, WranglerConfig, Zone } from "./model.ts";

/** @aiPurpose Resolve one exact named project resource and retain inspection readiness.
 * @aiUsage Mutate only the supplied snapshot and safe inspection result.
 */
export async function inspectResource({ snapshot, inspection, resource, sharedListings }: {
  snapshot: Snapshot;
  inspection: CloudflareInspection;
  resource: ResourceDefinition;
  sharedListings?: Map<string, Promise<Resource[]>>;
}): Promise<void> {
  try {
    const cacheKey = `${resource.kind}:${resource.path}:${resource.jurisdiction ?? ""}`;
    let listing = sharedListings?.get(cacheKey);
    if (!listing) {
      listing = listResources<Resource>({
        client: snapshot.client,
        path: resource.path,
        buckets: resource.kind === "r2",
        pageSize: resource.kind === "queue" ? 20 : PAGE_SIZE,
        jurisdiction: resource.jurisdiction,
      });
      sharedListings?.set(cacheKey, listing);
    }
    const values = await listing;
    if (resource.kind === "queue") {
      snapshot.queues = values;
    }
    resource.existing = selectExact({ values, name: resource.name, field: resource.nameField });
    resource.inspected = true;
    inspection.messages.push(`${resource.label}: ${resource.existing ? "reuse" : "missing"} ${resource.name}.`);
  } catch (error) {
    if (resource.kind === "d1") {
      resource.administratorCode = diagnoseAdministratorFailure(error);
    }
    inspection.manualActions.push(describeBlocker({ product: resource.label, error, permission: resource.permission }));
    inspection.findings.push(blockerFinding({ product: resource.label, error, permission: resource.permission }));
  }
}

/** @aiPurpose Define the project Worker, storage and scheduler resource identities.
 * @aiUsage Use the selected account/project and existing Wrangler jurisdiction.
 */
export function resourceDefinitions({ accountPath, projectName, config }: { accountPath: string; projectName: string; config: WranglerConfig }): ResourceDefinition[] {
  const resources: ResourceDefinition[] = [
    { kind: "worker", label: "Worker", name: projectName, nameField: "name", path: `${accountPath}/workers/workers`, permission: "Workers Scripts Read/Edit" },
    { kind: "d1", label: "D1", name: `${projectName}-db`, nameField: "name", path: `${accountPath}/d1/database`, permission: "D1 Read/Edit" },
    { kind: "kv", label: "KV", name: projectName, nameField: "title", path: `${accountPath}/storage/kv/namespaces`, permission: "Workers KV Storage Read/Edit" },
    { kind: "r2", label: "R2", name: `${projectName}-media`, nameField: "name", path: `${accountPath}/r2/buckets`, jurisdiction: config.r2_buckets?.find((binding) => binding.binding === "R2_BUCKET")?.jurisdiction, permission: "Workers R2 Storage Read/Edit (enable R2 in the dashboard if required)" },
    { kind: "queue", role: "primary", label: "Queue", name: `${projectName}-scheduler`, nameField: "queue_name", path: `${accountPath}/queues`, permission: "Queues Read/Edit" },
    { kind: "queue", role: "dlq", label: "Queue", name: `${projectName}-scheduler-dlq`, nameField: "queue_name", path: `${accountPath}/queues`, permission: "Queues Read/Edit" },
  ];
  return resources.filter((resource) => resource.kind === "worker"
    || resource.kind === "d1" && config.d1_databases?.some((binding) => binding.binding === "D1_DB")
    || resource.kind === "kv" && config.kv_namespaces?.some((binding) => ["KV_STORE", "OAUTH_KV"].includes(binding.binding))
    || resource.kind === "r2" && config.r2_buckets?.some((binding) => binding.binding === "R2_BUCKET")
    || resource.kind === "queue" && config.queues?.producers?.some((binding) => binding.binding === "SCHEDULER_QUEUE"));
}

function selectExact<T extends Resource>({ values, name, field }: { values: T[]; name: string; field: string }): T | undefined {
  const matches = values.filter((value) => value[field] === name);
  if (matches.length > 1) {
    throw new Error("ambiguous-resource");
  }
  return matches[0];
}

/** @aiPurpose Prepare target, domain, account and email binding configuration patches.
 * @aiUsage Pass a cloned config and accumulating changes for both preview and apply.
 */
export function patchProject({ config, changes, snapshot }: { config: WranglerConfig; changes: SetupChanges; snapshot: Snapshot }): void {
  const { target, zone } = snapshot;
  changes.wrangler.push(
    { path: ["name"], value: target.projectName },
    { path: ["account_id"], value: zone.account.id },
    { path: ["vars", "CLOUDFLARE_ACCOUNT_ID"], value: zone.account.id },
    { path: ["vars", "CLOUDFLARE_ZONE_ID"], value: zone.id },
  );
  patchDomain({ config, changes, target, zone });
  const emailBinding = config.send_email?.find((binding) => binding.name === "EMAIL");
  if (emailBinding) {
    changes.wrangler.push(
      { path: ["vars", "EMAIL_FROM"], value: `no-reply@notifications.${target.hostname}` },
      { path: ["vars", "EMAIL_FROM_NAME"], value: target.projectName },
      { path: ["vars", "EMAIL_REPLY_TO"], value: target.email },
    );
    patchBinding({ config, changes, path: ["send_email"], identity: { name: "EMAIL" }, fields: { remote: false, allowed_sender_addresses: [...new Set([...(emailBinding.allowed_sender_addresses ?? []), `no-reply@notifications.${target.hostname}`])] } });
  }
}

function patchDomain({ config, changes, target, zone }: { config: WranglerConfig; changes: SetupChanges; target: SetupTarget; zone: Zone }): void {
  const routes = config.routes ?? [];
  const domains = routes.filter((route): route is DomainRoute => typeof route !== "string" && route.custom_domain === true);
  const existing = domains.find((route) => route.pattern === target.hostname) ?? domains[0];
  if (!existing) {
    const route = { pattern: target.hostname, custom_domain: true };
    changes.wrangler.push(config.routes ? { path: ["routes", routes.length], value: route } : { path: ["routes"], value: [route] });
    return;
  }
  const index = routes.indexOf(existing);
  changes.wrangler.push({ path: ["routes", index, "pattern"], value: target.hostname });
  if (existing.zone_id !== undefined) {
    changes.wrangler.push({ path: ["routes", index, "zone_id"], value: zone.id });
  }
  if (existing.zone_name !== undefined) {
    changes.wrangler.push({ path: ["routes", index, "zone_name"], value: zone.name });
  }
}

/** @aiPurpose Prepare verified storage and queue binding patches.
 * @aiUsage Call only for inspected resources; retain the shared preview/apply patch path.
 */
export function patchResource({ config, changes, resource, snapshot }: { config: WranglerConfig; changes: SetupChanges; resource: ResourceDefinition; snapshot: Snapshot }): void {
  switch (resource.kind) {
    case "d1": {
      const id = resourceId({ resource, field: "uuid" });
      patchBinding({ config, changes, path: ["d1_databases"], identity: { binding: "D1_DB" }, fields: { database_name: resource.name, database_id: id } });
      break;
    }
    case "kv": {
      const id = resourceId({ resource, field: "id" });
      for (const { binding } of config.kv_namespaces?.filter((entry) => ["KV_STORE", "OAUTH_KV"].includes(entry.binding)) ?? []) {
        patchBinding({ config, changes, path: ["kv_namespaces"], identity: { binding }, fields: { id } });
      }
      break;
    }
    case "r2":
      patchBinding({ config, changes, path: ["r2_buckets"], identity: { binding: "R2_BUCKET" }, fields: { bucket_name: resource.name } });
      break;
    case "queue":
      if (resource.role !== "dlq") {
        patchScheduler({ config, changes, name: resource.name });
      }
      patchQueueIdentities({ config, changes, snapshot });
      break;
    case "worker":
      break;
  }
}

function patchQueueIdentities({ config, changes, snapshot }: { config: WranglerConfig; changes: SetupChanges; snapshot: Snapshot }): void {
  const names = new Set([
    ...(config.queues?.producers ?? []).map((producer) => producer.queue),
    ...(config.queues?.consumers ?? []).flatMap((consumer) =>
      consumer.dead_letter_queue ? [consumer.queue, consumer.dead_letter_queue] : [consumer.queue],
    ),
  ]);
  const identities = new Map<string, CloudflareQueueIdentity>();
  const knownQueues = [
    ...(snapshot.queues ?? []),
    ...snapshot.resources
      .filter((entry): entry is ResourceDefinition & { existing: Resource } => entry.kind === "queue" && entry.existing !== undefined)
      .map((entry) => entry.existing),
  ];
  for (const queue of knownQueues) {
    if (typeof queue.queue_name === "string" && typeof queue.queue_id === "string" && names.has(queue.queue_name)) {
      identities.set(queue.queue_name, { accountId: snapshot.zone.account.id, name: queue.queue_name, id: queue.queue_id });
    }
  }
  const value = JSON.stringify([...identities.values()].sort((left, right) => left.name.localeCompare(right.name)));
  const existingUpdate = changes.wrangler.find((update) => update.path.length === 2 && update.path[0] === "vars" && update.path[1] === "CLOUDFLARE_QUEUE_IDS");
  if (existingUpdate) {
    existingUpdate.value = value;
  } else {
    changes.wrangler.push({ path: ["vars", "CLOUDFLARE_QUEUE_IDS"], value });
  }
}

function resourceId({ resource, field }: { resource: ResourceDefinition; field: string }): string {
  const value = resource.existing?.[field];
  if (typeof value !== "string" || !value) {
    throw new Error(`missing-${resource.kind}-id`);
  }
  return value;
}

function patchScheduler({ config, changes, name }: { config: WranglerConfig; changes: SetupChanges; name: string }): void {
  const { producers = [], consumers = [] } = config.queues ?? {};
  const previousName = producers.find((binding) => binding.binding === "SCHEDULER_QUEUE")?.queue;
  patchBinding({ config, changes, path: ["queues", "producers"], identity: { binding: "SCHEDULER_QUEUE" }, fields: { queue: name } });
  const consumer = consumers.find((binding) => binding.queue === name) ?? consumers.find((binding) => binding.queue === previousName);
  patchBinding({ config, changes, path: ["queues", "consumers"], identity: { queue: consumer?.queue ?? name }, fields: { queue: name, dead_letter_queue: `${name}-dlq` } });
}

function patchBinding({ config, changes, path, identity, fields }: { config: WranglerConfig; changes: SetupChanges; path: string[]; identity: Record<string, unknown>; fields: Record<string, unknown> }): void {
  let parent: Record<string, unknown> = config;
  for (const segment of path.slice(0, -1)) {
    parent[segment] ??= {};
    parent = parent[segment] as Record<string, unknown>;
  }
  const key = path.at(-1)!;
  const entries = parent[key] as Record<string, unknown>[] | undefined;
  const binding = { ...identity, ...fields };
  if (!entries) {
    changes.wrangler.push({ path, value: [binding] });
    parent[key] = [binding];
    return;
  }
  const index = entries.findIndex((entry) => Object.entries(identity).every(([field, value]) => entry[field] === value));
  if (index === -1) {
    changes.wrangler.push({ path: [...path, entries.length], value: binding });
    entries.push(binding);
    return;
  }
  for (const [field, value] of Object.entries(fields)) {
    changes.wrangler.push({ path: [...path, index, field], value });
    entries[index][field] = value;
  }
}

/** @aiPurpose Describe missing resources and verified binding changes.
 * @aiUsage Use the same snapshot and patch mechanics as apply.
 */
export function getResourceCheckActions({ snapshot, config, expected, findings }: { snapshot: Snapshot; config: WranglerConfig; expected: SetupChanges; findings: SetupFinding[] }): string[] {
  const actions: string[] = [];
  for (const resource of snapshot.resources) {
    if (!resource.inspected) {
      continue;
    }
    if (!resource.existing) {
      actions.push(`Create ${resource.label} ${resource.name}.`);
      continue;
    }
    try {
      patchResource({ config, changes: expected, resource, snapshot });
    } catch {
      findings.push(setupFinding({ code: "cloudflare.identifier", kind: "manual", args: { product: resource.kind, name: resource.name } }));
      actions.push(`Verify the existing ${resource.label} ${resource.name} identifier before updating its binding.`);
    }
  }
  return actions;
}

/** @aiPurpose Read an existing Wrangler value by its native update path.
 * @aiUsage Compare with proposed patches without mutating the config.
 */
export function readConfigValue({ config, path }: { config: WranglerConfig; path: ConfigUpdate["path"] }): unknown {
  let value: unknown = config;
  for (const segment of path) {
    if (value === null || typeof value !== "object") {
      return undefined;
    }
    value = (value as Record<string | number, unknown>)[segment];
  }
  return value;
}
