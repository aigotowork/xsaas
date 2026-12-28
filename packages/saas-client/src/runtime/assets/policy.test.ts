/** @aiPurpose Pin the public immutable-resource boundary of the browser cache. */
import { describe, expect, test } from "vitest";

import { BROWSER_ASSET_WARM_LIMIT, isCacheableAssetResponse, isCacheableBrowserAsset, selectBrowserAssetWarmUrls } from "./policy";

const ORIGIN = "https://assets.example";
const ASSET = `${ORIGIN}/_next/static/sign-in-abcdef12.js`;

describe("browser asset cache policy", () => {
  test.each(["/_next/static/chunks/BCiCTKAo.js", "/_next/static/a-abcdef12.js", "/assets/a-abcdef12.css", "/assets/font-abcdef12.woff2"])("retains versioned %s", (pathname) => {
    expect(isCacheableBrowserAsset({ method: "GET", url: ORIGIN + pathname, origin: ORIGIN, cache: "default" })).toBe(true);
  });

  test.each([
    { url: `${ORIGIN}/sign-in`, method: "GET", cache: "default" },
    { url: `${ORIGIN}/api/get-session`, method: "GET", cache: "default" },
    { url: `${ORIGIN}/_next/static/runtime.js`, method: "GET", cache: "default" },
    { url: ASSET + "?_rsc=value", method: "GET", cache: "default" },
    { url: ASSET + "#private-fragment", method: "GET", cache: "default" },
    { url: "https://user:secret@assets.example/assets/a-abcdef12.js", method: "GET", cache: "default" },
    { url: "https://[invalid/assets/a-abcdef12.js", method: "GET", cache: "default" },
    { url: ASSET, method: "POST", cache: "default" },
    { url: ASSET, method: "GET", cache: "no-store" },
    { url: ASSET, method: "GET", cache: "reload" },
    { url: ASSET, method: "GET", cache: "no-cache" },
    { url: ASSET.replace(ORIGIN, "https://third-party.example"), method: "GET", cache: "default" },
  ] as const)("leaves $method $url outside the cache", (input) => {
    expect(isCacheableBrowserAsset({ ...input, origin: ORIGIN })).toBe(false);
  });

  test("deduplicates and bounds observed resources without collecting dynamic or third-party URLs", () => {
    const eligible = Array.from({ length: BROWSER_ASSET_WARM_LIMIT + 5 }, (_, index) => `${ORIGIN}/assets/chunk-${index}-abcdefgh.js`);
    expect(selectBrowserAssetWarmUrls({
      urls: ["/api/get-session", "/dashboard?_rsc=private", "https://third-party.example/assets/a-abcdefgh.js", ASSET, ASSET, ...eligible],
      origin: ORIGIN,
    })).toEqual([ASSET, ...eligible.slice(0, BROWSER_ASSET_WARM_LIMIT - 1)]);
  });

  test.each<Record<string, string>>([
    { "cache-control": "private, max-age=30" },
    { "cache-control": "public, no-store" },
    { "cache-control": "no-cache" },
    { "set-cookie": "session=value" },
    { vary: "*" },
    { vary: "Accept-Encoding, *" },
    { "content-type": "text/css-invalid" },
    { "content-type": "text/html" },
  ])("respects server policy %j", (headers) => {
    expect(isCacheableAssetResponse(new Response("asset", { headers: { "content-type": "text/javascript", "cache-control": "public, max-age=31536000, immutable", ...headers } }))).toBe(false);
  });

  test("does not retain responses without the immutable contract", () => {
    expect(isCacheableAssetResponse(new Response("asset", { headers: { "content-type": "text/javascript" } }))).toBe(false);
  });

  test("accepts an ordinary successful script but rejects an error", () => {
    const headers = { "content-type": "text/javascript", "cache-control": "public, max-age=31536000, immutable" };
    expect(isCacheableAssetResponse(new Response("asset", { headers }))).toBe(true);
    expect(isCacheableAssetResponse(new Response("unavailable", { status: 503, headers }))).toBe(false);
  });
});
