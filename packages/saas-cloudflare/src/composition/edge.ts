import "server-only";

import { cache as workersCache } from "cloudflare:workers";
import { SITE_DOMAIN } from "@xsaas/app/config/constants.ts";
import { getBuildId } from "@xsaas/saas-server/runtime/utils/build-id.ts";
import { createEdgeHtmlCache, createWorkersCachePurger, type EdgeHtmlCache, type EdgeHtmlCacheStore, type WorkersCacheAdministration } from "@xsaas/saas-cloudflare/edge/index.ts";

/** Per-request cache capability. Neither construction nor a cache hit loads the zone HTTP graph. */
export function createApplicationEdgeHtmlCache(): EdgeHtmlCache {
  return createEdgeHtmlCache({
    cache: getEdgeHtmlCacheStore(),
    now: Date.now,
    siteDomain: SITE_DOMAIN,
    buildId: getBuildId(),
    zonePurge: {
      isConfigured: async () => (await loadZonePurge()).isConfigured(),
      getConfig: async () => (await loadZonePurge()).getConfig(),
      purgeTags: async (input) => (await loadZonePurge()).purgeTags(input),
      purgePrefixes: async (input) => (await loadZonePurge()).purgePrefixes(input),
    },
  });
}

/** Runtime availability is selected here; domain invalidation never imports Cloudflare bindings. */
export function createApplicationWorkersCachePurger(): WorkersCacheAdministration {
  return createWorkersCachePurger({
    purge: typeof workersCache.purge === "function"
      ? (options) => workersCache.purge(options)
      : null,
  });
}

function getEdgeHtmlCacheStore(): EdgeHtmlCacheStore | null {
  const cacheStorage: CacheStorage | undefined = globalThis.caches;
  return cacheStorage && isWorkersCacheStorage(cacheStorage) ? cacheStorage.default : null;
}

function isWorkersCacheStorage(cacheStorage: CacheStorage): cacheStorage is CacheStorage & { default: EdgeHtmlCacheStore } {
  return "default" in cacheStorage;
}

async function loadZonePurge() {
  const { createApplicationCloudflareZonePurge } = await import("./cloudflare");
  return createApplicationCloudflareZonePurge();
}
