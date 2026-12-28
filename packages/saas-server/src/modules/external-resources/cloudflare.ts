/** @aiPurpose Resolve deployment metadata into Cloudflare instances and conservative console navigation. */
import type { CloudflareResourceMetadata, ExternalResource, ExternalResourceInput, ResourceAction, ResourceKind } from "./contracts";
import { defineResource, parseIdentifier } from "./directory";

const CLOUDFLARE_ORIGIN = "https://dash.cloudflare.com";
const HEX_ID = /^[a-f0-9]{32}$/i;
const DATABASE_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const WORKER_NAME = /^[a-z0-9_][a-z0-9_-]{0,62}$/i;
const BUCKET_NAME = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const SITE_KEY = /^[a-z0-9_-]{1,256}$/i;
const R2_JURISDICTIONS = new Set(["default", "eu", "us", "fedramp"]);

/** @aiPurpose Materialize Cloudflare services and merge aliases of the same KV namespace. @aiUsage Internal resolver consumes metadata only, never Cloudflare capability bindings. */
export function resolveCloudflareResources(input: ExternalResourceInput["cloudflare"]): ExternalResource[] {
  const { metadata } = input;
  const accountId = parseIdentifier({ value: input.accountId, pattern: HEX_ID });
  const workerName = parseIdentifier({ value: metadata.workerName, pattern: WORKER_NAME });
  const zoneId = parseIdentifier({ value: input.zoneId, pattern: HEX_ID });
  const siteKey = parseIdentifier({ value: input.turnstileSiteKey, pattern: SITE_KEY });
  const zoneName = parseIdentifier({ value: metadata.zoneName, pattern: /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i });
  const zone = zoneId ?? zoneName;
  const namespaceEntries: CloudflareResourceMetadata["namespaces"] = metadata.namespaces.length ? metadata.namespaces : [{ bindings: [] }];
  const buckets: CloudflareResourceMetadata["buckets"] = metadata.buckets.length ? metadata.buckets : [{ bindings: [] }];
  const queues: CloudflareResourceMetadata["queues"] = metadata.queues.length ? metadata.queues : [{ bindings: [] }];
  const resources = [
    defineResource({
      kind: "worker",
      target: { name: workerName, accountId, mode: null },
      actions: [action({
        accountId,
        service: "workers-and-pages",
        path: workerName ? `workers/services/view/${encodeURIComponent(workerName)}/production` : null,
        missingKeys: workerName ? [] : ["wrangler.name"],
      })],
    }),
    defineResource({
      kind: "dns",
      target: { name: zoneName ?? zoneId, accountId, mode: null },
      actions: [action({
        accountId,
        service: "websites",
        path: zone ? `${encodeURIComponent(zone)}/dns/records` : null,
        missingKeys: zone ? [] : ["CLOUDFLARE_ZONE_ID"],
      })],
    }),
  ];
  resources.push(...resolveD1Resources({ accountId, databases: metadata.databases }));
  resources.push(...resolveKvResources({ accountId, namespaceEntries }));
  resources.push(...resolveR2Resources({ accountId, buckets }));
  resources.push(...resolveQueueResources({ accountId, queues }));
  resources.push(...resolveProductResources({ accountId, metadata, zone }));
  resources.push(defineResource({
    kind: "turnstile",
    target: { name: siteKey, accountId, mode: null },
    actions: [action({
      accountId,
      service: "turnstile",
      path: siteKey ? `turnstile/widget/${encodeURIComponent(siteKey)}` : null,
      missingKeys: siteKey ? [] : ["NEXT_PUBLIC_TURNSTILE_SITE_KEY"],
    })],
  }));
  return resources;
}

function resolveD1Resources({ accountId, databases }: { accountId: string | null; databases: CloudflareResourceMetadata["databases"] }): ExternalResource[] {
  const entries: CloudflareResourceMetadata["databases"] = databases.length ? databases : [{ bindings: [] }];
  const resources: ExternalResource[] = [];
  for (const [index, database] of entries.entries()) {
    const id = parseIdentifier({ value: database.id, pattern: DATABASE_ID });
    resources.push(defineResource({
      kind: "d1",
      id: `d1:${id ?? index}`,
      target: { name: database.name ?? id ?? null, accountId, mode: null },
      bindings: database.bindings,
      actions: [action({
        accountId,
        service: "workers/d1",
        path: id ? `workers/d1/databases/${encodeURIComponent(id)}` : null,
        missingKeys: id ? [] : ["wrangler.d1_databases.database_id"],
      })],
    }));
  }
  return resources;
}

function resolveProductResources({ accountId, metadata, zone }: { accountId: string | null; metadata: CloudflareResourceMetadata; zone: string | null }): ExternalResource[] {
  const resources: ExternalResource[] = [];
  for (const { kind, service } of [
    { kind: "images", service: "images/images" },
    { kind: "emailSending", service: "email-service/sending" },
    { kind: "emailRouting", service: "email-service/routing" },
  ] satisfies { kind: ResourceKind; service: string }[]) {
    if ((kind === "images" && !metadata.images) || (kind === "emailSending" && !metadata.email) || (kind === "emailRouting" && !zone)) {
      continue;
    }
    resources.push(defineResource({
      kind,
      target: { name: null, accountId, mode: null },
      actions: [action({ accountId, service })],
    }));
  }
  return resources;
}

function resolveKvResources({ accountId, namespaceEntries }: { accountId: string | null; namespaceEntries: CloudflareResourceMetadata["namespaces"] }): ExternalResource[] {
  const namespaces = new Map<string, { id: string | null; bindings: string[] }>();
  for (const [index, namespace] of namespaceEntries.entries()) {
    const id = parseIdentifier({ value: namespace.id, pattern: HEX_ID })?.toLowerCase() ?? null;
    const key = id ?? `missing:${index}`;
    const previous = namespaces.get(key);
    if (previous) {
      previous.bindings.push(...namespace.bindings);
    } else {
      namespaces.set(key, { id, bindings: [...namespace.bindings] });
    }
  }
  const resources: ExternalResource[] = [];
  for (const [key, namespace] of namespaces) {
    resources.push(defineResource({
      kind: "kv",
      id: `kv:${key}`,
      target: { name: namespace.id, accountId, mode: null },
      bindings: namespace.bindings,
      actions: [action({
        accountId,
        service: "workers/kv/namespaces",
        path: namespace.id ? `workers/kv/namespaces/${encodeURIComponent(namespace.id)}` : null,
        missingKeys: namespace.id ? [] : ["wrangler.kv_namespaces.id"],
      })],
    }));
  }
  return resources;
}

function resolveR2Resources({ accountId, buckets }: { accountId: string | null; buckets: CloudflareResourceMetadata["buckets"] }): ExternalResource[] {
  const resources: ExternalResource[] = [];
  for (const [index, bucket] of buckets.entries()) {
    const name = parseIdentifier({ value: bucket.name, pattern: BUCKET_NAME });
    const jurisdiction = bucket.jurisdiction ?? "default";
    resources.push(defineResource({
      kind: "r2",
      id: `r2:${bucket.jurisdiction ?? "default"}:${name ?? index}`,
      target: { name, accountId, mode: null },
      bindings: bucket.bindings,
      actions: [action({
        accountId,
        service: "r2/overview",
        path: name && R2_JURISDICTIONS.has(jurisdiction) ? `r2/${jurisdiction}/buckets/${encodeURIComponent(name)}` : null,
        missingKeys: name ? [] : ["wrangler.r2_buckets.bucket_name"],
      })],
    }));
  }
  return resources;
}

function resolveQueueResources({ accountId, queues }: { accountId: string | null; queues: CloudflareResourceMetadata["queues"] }): ExternalResource[] {
  return queues.map((queue, index) => {
    const id = queue.accountId === accountId ? parseIdentifier({ value: queue.id, pattern: HEX_ID }) : null;
    return defineResource({
      kind: "queue",
      id: `queue:${id ?? index}`,
      target: { name: queue.name ?? null, accountId, mode: null },
      bindings: queue.bindings,
      actions: [action({
        accountId,
        service: "workers/queues",
        path: id ? `workers/queues/${encodeURIComponent(id)}` : null,
        missingKeys: id ? [] : ["CLOUDFLARE_QUEUE_IDS"],
      })],
    });
  });
}

function action({ accountId, service, path, missingKeys = [] }: { accountId: string | null; service: string; path?: string | null; missingKeys?: readonly string[] }): ResourceAction {
  const missing = [...(accountId ? [] : ["CLOUDFLARE_ACCOUNT_ID"]), ...missingKeys];
  if (accountId) {
    return { id: "overview", href: `${CLOUDFLARE_ORIGIN}/${encodeURIComponent(accountId)}/${path ?? service}`, scope: path ? "resource" : "service", missingKeys: missing };
  }
  return { id: "overview", href: `${CLOUDFLARE_ORIGIN}/?to=${encodeURIComponent(`/:account/${service}`)}`, scope: "service", missingKeys: missing };
}

