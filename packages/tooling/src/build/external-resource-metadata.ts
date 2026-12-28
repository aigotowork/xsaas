/** @aiPurpose Project the selected Wrangler deployment into safe resource identities at build time. */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnv } from "vite";
import { unstable_readConfig, type Unstable_RawConfig } from "wrangler";

import type { CloudflareQueueIdentity, CloudflareResourceMetadata } from "@xsaas/saas-server/modules/external-resources/index.ts";
import { resolveApplicationContext, type ApplicationContext } from "../application/context.mjs";

const WRANGLER_CONFIG_EXTENSIONS = ["jsonc", "json", "toml"];

/**
 * @aiPurpose Read the same environment and Wrangler configuration selected by the Cloudflare Vite plugin.
 * @aiUsage Call from Vite configuration with its mode; only the returned allowlist may enter build defines.
 */
export function readExternalResourceMetadata({
  mode,
  context = resolveApplicationContext(),
}: {
  mode: string;
  context?: ApplicationContext;
}): CloudflareResourceMetadata {
  const root = context.hostRoot;
  const environment = loadEnv(mode, root, ["CLOUDFLARE_", "WRANGLER_HYPERDRIVE_LOCAL_CONNECTION_STRING_"]);
  const configuredPath = environment.CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH;
  const configPath = configuredPath
    ? resolve(root, configuredPath)
    : WRANGLER_CONFIG_EXTENSIONS.map((extension) => resolve(root, `wrangler.${extension}`))
      .find((candidate) => existsSync(candidate));

  if (!configPath) {
    throw new Error("No Wrangler configuration was found for external resource metadata.");
  }

  const config = unstable_readConfig(
    { config: configPath, env: environment.CLOUDFLARE_ENV ?? "" },
    { preserveOriginalMain: true, hideWarnings: true },
  );

  return projectExternalResourceMetadata({ config });
}

/**
 * @aiPurpose Keep explicit resource identities and bindings without retaining configuration or secrets.
 * @aiUsage Supply an already selected Wrangler configuration; this pure projection does not select an env.
 */
export function projectExternalResourceMetadata({
  config,
}: {
  config: Unstable_RawConfig;
}): CloudflareResourceMetadata {
  const workerName = nonempty(config.name);
  const zones = new Set(
    [config.route, ...(config.routes ?? [])].flatMap((route) => {
      const zone = typeof route === "object" && route !== null && "zone_name" in route
        ? nonempty(route.zone_name)
        : undefined;
      return zone ? [zone] : [];
    }),
  );
  const zoneName = zones.size === 1 ? [...zones][0] : undefined;
  const queueIdentities = readQueueIdentities(config.vars?.CLOUDFLARE_QUEUE_IDS);

  return {
    ...(workerName ? { workerName } : {}),
    ...(zoneName ? { zoneName } : {}),
    databases: mergeBindings({
      resources: (config.d1_databases ?? []).map((database) => {
        const id = nonempty(database.database_id);
        const name = nonempty(database.database_name);
        const binding = nonempty(database.binding);
        return { ...(id ? { id } : {}), ...(name ? { name } : {}), bindings: binding ? [binding] : [] };
      }),
    }),
    namespaces: (config.kv_namespaces ?? []).map((namespace) => {
      const id = nonempty(namespace.id);
      const binding = nonempty(namespace.binding);
      return { ...(id ? { id } : {}), bindings: binding ? [binding] : [] };
    }),
    buckets: mergeBindings({
      resources: (config.r2_buckets ?? []).map((bucket) => {
        const name = nonempty(bucket.bucket_name);
        const binding = nonempty(bucket.binding);
        const jurisdiction = nonempty(bucket.jurisdiction);
        return { ...(name ? { name } : {}), ...(jurisdiction ? { jurisdiction } : {}), bindings: binding ? [binding] : [] };
      }),
    }),
    queues: mergeBindings({
      resources: [
        ...(config.queues?.producers ?? []).map((producer) => {
          const name = nonempty(producer.queue);
          const binding = nonempty(producer.binding);
          return { ...(name ? { name } : {}), bindings: binding ? [binding] : [] };
        }),
        ...(config.queues?.consumers ?? []).flatMap((consumer) => {
          const names = [nonempty(consumer.queue), nonempty(consumer.dead_letter_queue)]
            .filter((name): name is string => Boolean(name));
          return names.map((name) => ({ name, bindings: [] as string[] }));
        }),
      ],
    }).map((queue) => {
      const matches = queueIdentities.filter((identity) => identity.name === queue.name && identity.accountId === config.account_id);
      const identity = matches.length === 1 ? matches[0] : undefined;
      return { ...queue, ...(identity ? { id: identity.id, accountId: identity.accountId } : {}) };
    }),
    images: Boolean(nonempty(config.images?.binding)),
    email: (config.send_email ?? []).some((email) => Boolean(nonempty(email.name))),
  };
}

function readQueueIdentities(value: unknown): CloudflareQueueIdentity[] {
  if (typeof value !== "string") {
    return [];
  }
  try {
    const rows: unknown = JSON.parse(value);
    if (!Array.isArray(rows)) {
      return [];
    }
    return rows.flatMap((row: unknown) => {
      if (typeof row !== "object" || row === null || !("accountId" in row) || typeof row.accountId !== "string"
        || !("name" in row) || typeof row.name !== "string" || !("id" in row) || typeof row.id !== "string") {
        return [];
      }
      return [{ accountId: row.accountId, name: row.name, id: row.id }];
    });
  } catch {
    return [];
  }
}

function mergeBindings<T extends CloudflareResourceMetadata["databases"][number] & CloudflareResourceMetadata["buckets"][number]>({
  resources,
}: {
  resources: T[];
}): T[] {
  let merged = resources;
  let previousLength: number;
  do {
    previousLength = merged.length;
    const groups: T[] = [];
    for (const resource of merged) {
      const existing = groups.find((candidate) => {
        if ((resource.jurisdiction ?? "default") !== (candidate.jurisdiction ?? "default")) {
          return false;
        }
        if (resource.id && candidate.id) {
          return resource.id === candidate.id;
        }
        return Boolean(resource.name && resource.name === candidate.name);
      });

      if (existing) {
        existing.bindings = [...new Set([...existing.bindings, ...resource.bindings])];
        if (resource.id) {
          existing.id ??= resource.id;
        }
        if (resource.name) {
          existing.name ??= resource.name;
        }
      } else {
        groups.push({ ...resource, bindings: [...new Set(resource.bindings)] });
      }
    }
    merged = groups;
    // A later entry can connect earlier ID-only and name-only references.
  } while (merged.length < previousLength);
  return merged;
}

function nonempty(value: string | undefined): string | undefined {
  return value?.trim() || undefined;
}
