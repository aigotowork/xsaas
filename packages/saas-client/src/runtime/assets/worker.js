/** @aiPurpose Cache immutable browser assets without retaining pages, credentials or application data. */
/* global __BROWSER_ASSET_BUILD_ID__ */
import {
  BROWSER_ASSET_CACHE_PREFIX,
  BROWSER_ASSET_CACHE_LIMIT,
  BROWSER_ASSET_WARM_LIMIT,
  BROWSER_ASSET_WARM_MESSAGE,
  isCacheableAssetResponse,
  isCacheableBrowserAsset,
  selectBrowserAssetWarmUrls,
} from "./policy";

const CACHE_NAME = BROWSER_ASSET_CACHE_PREFIX + __BROWSER_ASSET_BUILD_ID__;
let cacheWrites = Promise.resolve();
let assetWarming = null;

self.addEventListener("activate", (event) => {
  event.waitUntil(activate());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (!isCacheableBrowserAsset({
    method: request.method,
    url: request.url,
    origin: self.location.origin,
    cache: request.cache,
  })) {
    return;
  }

  event.respondWith(readAsset({ request, event }));
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (event.origin !== self.location.origin || event.source?.type !== "window" || assetWarming
    || data?.type !== BROWSER_ASSET_WARM_MESSAGE || !Array.isArray(data.urls)
    || data.urls.length > BROWSER_ASSET_WARM_LIMIT || !data.urls.every((url) => typeof url === "string")) {
    return;
  }

  const urls = selectBrowserAssetWarmUrls({ urls: data.urls, origin: self.location.origin });
  if (urls.length === 0) {
    return;
  }
  assetWarming = warmObservedAssets({ urls, source: event.source, event }).finally(() => {
    assetWarming = null;
  });
  event.waitUntil(assetWarming);
});

async function warmObservedAssets({ urls, source, event }) {
  const client = await self.clients.get(source.id).catch(() => undefined);
  if (!client || client.type !== "window" || new URL(client.url).origin !== self.location.origin) {
    return;
  }
  for (const url of urls) {
    try {
      const request = new Request(url, { credentials: "omit", mode: "same-origin", redirect: "error" });
      await readAsset({ request, event });
      await cacheWrites;
    } catch {
      // Warming is optional; a missing/offline asset must not stop retention of the others.
    }
  }
}

async function activate() {
  try {
    const names = await caches.keys();
    for (const name of names) {
      if (name.startsWith(BROWSER_ASSET_CACHE_PREFIX) && name !== CACHE_NAME) {
        await caches.delete(name);
      }
    }
    const cache = await caches.open(CACHE_NAME);
    await trim(cache);
  } catch (error) {
    console.warn("Browser asset cache activation failed", error);
  }
  await self.clients.claim();
}

async function readAsset({ request, event }) {
  const cache = await caches.open(CACHE_NAME).catch(() => null);
  const cached = await cache?.match(request).catch(() => undefined);
  if (cached) {
    return cached;
  }

  const response = await fetch(request);
  if (cache && isCacheableAssetResponse(response)) {
    const copy = response.clone();
    // Serialize retention so simultaneous chunk downloads cannot overrun the same cap.
    cacheWrites = cacheWrites.then(async () => {
      await cache.put(request, copy);
      await trim(cache);
    }).catch((error) => {
      console.warn("Browser asset cache write failed", error);
    });
    event.waitUntil(cacheWrites);
  }
  return response;
}

async function trim(cache) {
  const requests = await cache.keys();
  for (const request of requests.slice(0, Math.max(0, requests.length - BROWSER_ASSET_CACHE_LIMIT))) {
    await cache.delete(request);
  }
}
