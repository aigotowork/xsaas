/** @aiPurpose Exercise actual worker updates, cache ownership and retention in Chromium. */
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright";
import { expect, test } from "vitest";

import { BROWSER_ASSET_CACHE_LIMIT, BROWSER_ASSET_CACHE_PREFIX, BROWSER_ASSET_WARM_MESSAGE } from "@xsaas/saas-client/runtime/assets/policy.ts";

test("waits for old pages before replacing a release and bounds only its own asset cache", async () => {
  const workerSources = await Promise.all(["first", "second"].map(async (release) => {
    const result = await build({
      entryPoints: [fileURLToPath(new URL(import.meta.resolve("@xsaas/saas-client/runtime/assets/worker.js")))],
      bundle: true, write: false, platform: "browser", target: "es2022",
      define: { __BROWSER_ASSET_BUILD_ID__: JSON.stringify(release) },
    });
    return result.outputFiles[0].text;
  }));
  let version = 0;
  const server = createServer((request, response) => {
    if (request.url === "/asset-worker.js") {
      response.writeHead(200, { "content-type": "text/javascript", "cache-control": "no-store" });
      response.end(workerSources[version]);
    } else if (request.url?.startsWith("/assets/")) {
      response.writeHead(200, { "content-type": "text/javascript", "cache-control": "public, max-age=31536000, immutable" });
      response.end("export const immutable = true;");
    } else {
      response.writeHead(200, { "content-type": "text/html" });
      response.end('<!doctype html><html><body>Worker lifecycle fixture<script type="module" src="/assets/first-abcdefgh.js"></script></body></html>');
    }
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Expected fixture server port");
  }
  const origin = `http://127.0.0.1:${address.port}`;
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: "allow" });
  try {
    const page = await context.newPage();
    await page.goto(origin);
    await page.evaluate(async () => {
      await caches.open("unrelated-application");
      await navigator.serviceWorker.register("/asset-worker.js");
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const observed = await page.evaluate(() => performance.getEntriesByType("resource").map((entry) => entry.name));
    const firstVisitAsset = `${origin}/assets/first-abcdefgh.js`;
    expect(observed).toContain(firstVisitAsset);
    await page.evaluate(({ type, url }) => {
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- This is ServiceWorker.postMessage, which has no targetOrigin argument.
      navigator.serviceWorker.controller!.postMessage({ type, urls: [url] });
    }, {
      type: BROWSER_ASSET_WARM_MESSAGE,
      url: firstVisitAsset,
    });
    await expect.poll(() => page.evaluate(async (url) => Boolean(await caches.match(url)), firstVisitAsset)).toBe(true);
    await page.evaluate(async () => fetch("/assets/old-abcdefgh.js"));
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).some((key) => key.endsWith(":first")))).toBe(true);

    version = 1;
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update());
    await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting));
    expect(await page.evaluate(() => caches.keys())).toContain(`${BROWSER_ASSET_CACHE_PREFIX}first`);
    await page.close();

    const current = await context.newPage();
    await current.goto(origin);
    await current.waitForFunction(async (prefix) => {
      const keys = await caches.keys();
      return keys.includes(`${prefix}second`) && !keys.includes(`${prefix}first`);
    }, BROWSER_ASSET_CACHE_PREFIX);
    await current.waitForFunction(() => navigator.serviceWorker.controller !== null);
    expect(await current.evaluate(() => caches.keys())).toContain("unrelated-application");

    await current.evaluate(async (limit) => {
      for (let index = 0; index < limit + 3; index++) {
        await fetch(`/assets/entry-${index}-abcdefgh.js`);
      }
    }, BROWSER_ASSET_CACHE_LIMIT);
    await expect.poll(() => current.evaluate(async ({ prefix, limit }) => {
      const cache = await caches.open(`${prefix}second`);
      const entries = (await cache.keys()).map((request) => request.url);
      return { count: entries.length, oldestAbsent: !entries.includes(new URL("/assets/entry-0-abcdefgh.js", location.origin).href),
        newestPresent: entries.includes(new URL(`/assets/entry-${limit + 2}-abcdefgh.js`, location.origin).href) };
    }, { prefix: BROWSER_ASSET_CACHE_PREFIX, limit: BROWSER_ASSET_CACHE_LIMIT })).toEqual({
      count: BROWSER_ASSET_CACHE_LIMIT, oldestAbsent: true, newestPresent: true,
    });
    const retained = await current.evaluate(async (prefix) => {
      const cache = await caches.open(`${prefix}second`);
      return { oldest: Boolean(await cache.match("/assets/entry-0-abcdefgh.js")), entries: (await cache.keys()).map((request) => request.url) };
    }, BROWSER_ASSET_CACHE_PREFIX);
    expect(retained.oldest).toBe(false);
    expect(retained.entries).toContain(`${origin}/assets/entry-${BROWSER_ASSET_CACHE_LIMIT + 2}-abcdefgh.js`);
  } finally {
    await context.close();
    await browser.close();
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
