/** @aiPurpose Resolve explicit Cloudflare zone identity and preserve cache, retry and purge boundaries. */
import "server-only";

import { ZONE_PURGE_TAGS_PER_REQUEST } from "@xsaas/app/config/constants.ts";
import type { CloudflareZonePurge, CloudflareZonePurgeDependencies } from "./contracts";

const WORKER_ZONE_ID_CACHE_TTL_SECONDS = 24 * 60 * 60;
const WORKER_ZONE_LOOKUP_FAILURE_TTL_MS = 60_000;

/** @aiPurpose Resolve the Worker's zone and purge cache. @aiUsage Supply an HTTP client, KV port, clock and isolate-local scalar lookup state. */
export function createCloudflareZonePurge({
  client,
  accountId,
  configuredZoneId,
  siteDomain,
  zoneCache,
  lookupState,
  now,
}: CloudflareZonePurgeDependencies): CloudflareZonePurge {
  async function resolveZoneId(): Promise<string | null> {
    if (configuredZoneId) {
      return configuredZoneId;
    }

    if (lookupState.zoneId) {
      return lookupState.zoneId;
    }

    if (lookupState.failedAt !== null && now() - lookupState.failedAt < WORKER_ZONE_LOOKUP_FAILURE_TTL_MS) {
      return null;
    }

    try {
      const zoneId = await readCachedZoneId() || await lookupZoneId();
      lookupState.zoneId = zoneId;
      lookupState.failedAt = null;
      return zoneId;
    } catch (error) {
      lookupState.failedAt = now();
      console.warn("getWorkerZoneId: zone lookup failed", error);
      return null;
    }
  }

  async function readCachedZoneId(): Promise<string | null> {
    try {
      return (await zoneCache?.read()) ?? null;
    } catch (error) {
      console.error("readCachedWorkerZoneId: KV read failed", error);
      return null;
    }
  }

  async function lookupZoneId(): Promise<string> {
    if (!accountId || !client) {
      throw new Error("CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required to resolve the zone.");
    }

    const response = await client.request<CloudflareWorkersDomain[]>({
      path: `/accounts/${accountId}/workers/domains`,
      query: { hostname: siteDomain },
    });
    const zoneId = response.result?.find((domain) => domain.zone_id)?.zone_id ?? null;
    if (!zoneId) {
      throw new Error(`No Cloudflare zone is attached to ${siteDomain}.`);
    }

    try {
      await zoneCache?.write({ zoneId, expirationTtl: WORKER_ZONE_ID_CACHE_TTL_SECONDS });
    } catch (error) {
      console.error("writeCachedWorkerZoneId: KV write failed", error);
    }
    return zoneId;
  }

  async function getConfig(): Promise<{ zoneId: string } | null> {
    if (!client) {
      return null;
    }

    const zoneId = await resolveZoneId();
    return zoneId ? { zoneId } : null;
  }

  async function postPurgeChunks({ kind, values, zoneId }: {
    kind: "prefixes" | "tags";
    values: string[];
    zoneId: string;
  }): Promise<void> {
    if (values.length === 0) {
      return;
    }

    const configuredClient = requireClient();
    for (let index = 0; index < values.length; index += ZONE_PURGE_TAGS_PER_REQUEST) {
      await configuredClient.request({
        method: "POST",
        path: `/zones/${zoneId}/purge_cache`,
        body: { [kind]: values.slice(index, index + ZONE_PURGE_TAGS_PER_REQUEST) },
      });
    }
  }

  function requireClient() {
    if (!client) {
      throw new Error("CLOUDFLARE_API_TOKEN is not configured.");
    }
    return client;
  }

  return {
    resolveZoneId,
    getConfig,
    isConfigured: async () => (await getConfig()) !== null,
    purgeEverything: async ({ zoneId }) => {
      const response = await requireClient().request<{ id?: string } | null>({
        method: "POST",
        path: `/zones/${zoneId}/purge_cache`,
        body: { purge_everything: true },
      });
      return { purgeId: response.result?.id ?? null };
    },
    purgeTags: ({ tags, zoneId }) => postPurgeChunks({ kind: "tags", values: tags, zoneId }),
    purgePrefixes: ({ prefixes, zoneId }) => postPurgeChunks({ kind: "prefixes", values: prefixes, zoneId }),
  };
}

interface CloudflareWorkersDomain {
  hostname?: string;
  zone_id?: string;
}
