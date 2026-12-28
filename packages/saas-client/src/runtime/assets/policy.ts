/** @aiPurpose Define which immutable browser assets can be retained across requests. */

export const BROWSER_ASSET_CACHE_PREFIX = "browser-assets:";
export const BROWSER_ASSET_CACHE_LIMIT = 160;
export const BROWSER_ASSET_WORKER_PATH = "/asset-worker.js";
export const BROWSER_ASSET_WARM_MESSAGE = "browser-assets:warm";
// Bound first-visit HTTP-cache reads while leaving most retention capacity for later navigation.
export const BROWSER_ASSET_WARM_LIMIT = 32;
const BROWSER_ASSET_URL_MAX_LENGTH = 2048;

const VERSIONED_ASSET_PATH = /^\/(?:_next\/static|assets)\/(?:[^/]+\/)*(?:[^/]+-[A-Za-z0-9_-]{8,}|[A-Za-z0-9_-]{8})\.(?:m?js|css|woff2?|ttf|otf)$/u;
const CACHEABLE_CONTENT_TYPE = /^(?:text\/(?:javascript|css)|application\/(?:javascript|x-javascript|font-woff)|font\/[^;\s]+)(?:\s*;|$)/iu;

/** @aiPurpose Select same-origin versioned assets. @aiUsage Never pass navigations or dynamic application responses into a resource cache. */
export function isCacheableBrowserAsset({
  method,
  url,
  origin,
  cache,
}: {
  method: string;
  url: string;
  origin: string;
  cache: RequestCache;
}): boolean {
  if (url.length > BROWSER_ASSET_URL_MAX_LENGTH) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(url, origin);
  } catch {
    return false;
  }
  return method === "GET" && !["no-store", "no-cache", "reload"].includes(cache) && parsed.origin === origin
    && parsed.search === "" && parsed.hash === "" && !parsed.username && !parsed.password
    && VERSIONED_ASSET_PATH.test(parsed.pathname);
}

/** @aiPurpose Select a bounded set of already observed immutable asset URLs. @aiUsage Pass ResourceTiming names; the worker independently validates the same URL policy. */
export function selectBrowserAssetWarmUrls({ urls, origin }: { urls: readonly string[]; origin: string }): string[] {
  const selected = new Set<string>();
  for (const url of urls) {
    if (isCacheableBrowserAsset({ method: "GET", url, origin, cache: "default" })) {
      selected.add(new URL(url, origin).href);
      if (selected.size === BROWSER_ASSET_WARM_LIMIT) {
        break;
      }
    }
  }
  return [...selected];
}

/** @aiPurpose Respect server refusals to retain an asset. @aiUsage Validate the network response before adding it to CacheStorage. */
export function isCacheableAssetResponse(response: Response): boolean {
  return response.status === 200 && !response.redirected
    && /(?:^|,)\s*immutable\s*(?:,|$)/iu.test(response.headers.get("cache-control") ?? "")
    && !/(?:^|,)\s*(?:private|no-store|no-cache)(?:\s|,|=|$)/iu.test(response.headers.get("cache-control") ?? "")
    && !response.headers.has("set-cookie")
    && !/(?:^|,)\s*\*\s*(?:,|$)/u.test(response.headers.get("vary") ?? "")
    && CACHEABLE_CONTENT_TYPE.test(response.headers.get("content-type") ?? "");
}
