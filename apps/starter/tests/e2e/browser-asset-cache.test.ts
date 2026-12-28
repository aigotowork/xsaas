/** @aiPurpose Verify immutable browser assets survive network loss without caching application responses. */
import { chromium } from "playwright";
import { expect, test } from "vitest";

import { BROWSER_ASSET_CACHE_PREFIX, BROWSER_ASSET_WORKER_PATH, selectBrowserAssetWarmUrls } from "@xsaas/saas-client/runtime/assets/policy.ts";
import { getE2ERuntimeEnv } from "./e2e-environment.mjs";

test("warms a first-visit static chunk before an explicit refetch and retains it offline without application responses", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: "allow" });
  try {
    const page = await context.newPage();
    await page.goto(new URL("/sign-in", getE2ERuntimeEnv().E2E_BASE_URL).toString());
    await page.evaluate(async () => navigator.serviceWorker.ready);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

    const assetUrls = await page.evaluate(() => performance.getEntriesByType("resource").map((entry) => entry.name));
    const origin = new URL(page.url()).origin;
    const assetUrl = selectBrowserAssetWarmUrls({ urls: assetUrls, origin }).find((url) => url.endsWith(".js"));
    expect(assetUrl).toBeDefined();

    await expect.poll(async () => page.evaluate(async ({ url, prefix }) => {
      const names = (await caches.keys()).filter((name) => name.startsWith(prefix));
      for (const name of names) {
        if (await (await caches.open(name)).match(url)) {
          return true;
        }
      }
      return false;
    }, { url: assetUrl!, prefix: BROWSER_ASSET_CACHE_PREFIX })).toBe(true);

    const original = await page.evaluate(async (url) => {
      const response = await caches.match(url);
      if (!response) {
        throw new Error("First-visit asset was not warmed");
      }
      return response.text();
    }, assetUrl!);

    await context.setOffline(true);
    const [offlineResponse, retained] = await Promise.all([
      page.waitForResponse(assetUrl!),
      page.evaluate(async (url) => (await fetch(url)).text(), assetUrl!),
    ]);
    expect(offlineResponse.fromServiceWorker()).toBe(true);
    expect(retained).toBe(original);
    await context.setOffline(false);

    const facts = await page.evaluate(async ({ prefix, workerPath }) => {
      await fetch("/api/get-session", { cache: "no-store" });
      await fetch("/sign-in", { headers: { accept: "text/html" } });
      const registration = await navigator.serviceWorker.getRegistration();
      const names = (await caches.keys()).filter((name) => name.startsWith(prefix));
      const urls: string[] = [];
      for (const name of names) {
        urls.push(...(await (await caches.open(name)).keys()).map((request) => request.url));
      }
      return {
        correctWorker: new URL(registration!.active!.scriptURL).pathname === workerPath,
        cachedPathnames: urls.map((url) => new URL(url).pathname),
      };
    }, { prefix: BROWSER_ASSET_CACHE_PREFIX, workerPath: BROWSER_ASSET_WORKER_PATH });

    expect(facts.correctWorker).toBe(true);
    expect(facts.cachedPathnames.length).toBeGreaterThan(0);
    expect(facts.cachedPathnames.every((pathname) => pathname.startsWith("/_next/static/"))).toBe(true);
    expect(facts.cachedPathnames).not.toContain("/api/get-session");
    expect(facts.cachedPathnames).not.toContain("/sign-in");
  } finally {
    await context.close();
    await browser.close();
  }
});
