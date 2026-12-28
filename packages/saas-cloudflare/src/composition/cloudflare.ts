import "server-only";

import { env as workerEnv } from "cloudflare:workers";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { SITE_DOMAIN } from "@xsaas/app/config/constants.ts";
import { APP_KV_PREFIXES } from "@xsaas/saas-server/runtime/policy/cache/kv-prefixes.ts";
import { createCloudflareApiClient, createCloudflareZonePurge, type CloudflareZoneLookupState, type CloudflareZonePurge } from "@xsaas/saas-cloudflare/providers/index.ts";

// Only settled scalar values survive a request. Pending binding/fetch promises never do.
let lookupIdentity: { accountId: string; apiToken: string } | undefined;
let lookupState: CloudflareZoneLookupState = { zoneId: null, failedAt: null };

/** Request-local client/KV adapters share only the zone lookup's completed result and retry clock. */
export function createApplicationCloudflareZonePurge(): CloudflareZonePurge {
  const { accountId = "", apiToken = "", zoneId = "" } = getServerConfig().cloudflare;
  if (lookupIdentity?.accountId !== accountId || lookupIdentity.apiToken !== apiToken) {
    lookupIdentity = { accountId, apiToken };
    lookupState = { zoneId: null, failedAt: null };
  }

  const cache = workerEnv.KV_STORE;
  const key = `${APP_KV_PREFIXES.workerZone}${SITE_DOMAIN}`;
  return createCloudflareZonePurge({
    client: apiToken ? createCloudflareApiClient({ apiToken, fetcher: fetch }) : null,
    accountId,
    configuredZoneId: zoneId,
    siteDomain: SITE_DOMAIN,
    zoneCache: cache ? {
      read: () => cache.get(key),
      write: ({ zoneId: resolvedZoneId, expirationTtl }) => cache.put(key, resolvedZoneId, { expirationTtl }),
    } : null,
    now: Date.now,
    lookupState,
  });
}
