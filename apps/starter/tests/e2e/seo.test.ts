import { expect, test } from "vitest";
import { fetchAppPath } from "./app-frame";
import { API_AUTH_DOCS_PATH, API_DOCS_PATH, MCP_DOCS_PATH } from "../../config/constants";
import { contentConfig } from "../../config/content-sources";
import { SEO_INDEXING_ENABLED } from "../../config/seo";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "../../config/i18n/config";
import { isCmsFixtureSelected, SEEDED_BLOG_ENTRY_PATH, SEEDED_DOCS_ENTRY_PATH } from "./seed-fixtures";
import { escapeRegExp } from "@xsaas/saas-server/runtime/utils/escape-regexp.ts";

function expectAbsoluteLoc(body: string, pathname: string): void {
  expect(body).toMatch(
    new RegExp(`<loc>https?://[^<]+${escapeRegExp(pathname)}</loc>`)
  );
}

test.runIf(SEO_INDEXING_ENABLED)("serves robots.txt with public crawl rules and protected route exclusions", async () => {
  const response = await fetchAppPath("/robots.txt");

  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toMatch(/^text\/plain\b/);

  const body = await response.text();
  expect(body).toMatch(/^Allow: \/$/m);
  expect(body).toMatch(/^Disallow: \/dashboard\/$/m);
  expect(body).toMatch(/^Disallow: \/verify-email$/m);
  expect(body).toMatch(/^Sitemap: https?:\/\/\S+\/sitemap\.xml$/m);
});

// Protected routes live under `app/[locale]`, so each is reachable at `/<locale>/...` too. The
// bare-path rules above only cover the default locale, which the `as-needed` prefix leaves unprefixed.
test.runIf(SEO_INDEXING_ENABLED)("excludes protected routes under every served locale prefix", async () => {
  const response = await fetchAppPath("/robots.txt");
  const body = await response.text();
  const prefixedLocales = ENABLED_LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);

  for (const locale of prefixedLocales) {
    for (const pathname of ["/dashboard/", "/verify-email", "/oauth/"]) {
      expect(body).toMatch(
        new RegExp(`^Disallow: ${escapeRegExp(`/${locale}${pathname}`)}$`, "m")
      );
    }
  }

  // With I18N_ENABLED false the loop above is empty, which would pass while asserting nothing.
  // Assert the disabled mode's real contract instead: no prefixed rule may exist at all.
  if (prefixedLocales.length === 0) {
    expect(body).not.toMatch(/^Disallow: \/[a-z]{2}(?:-[A-Z]{2})?\/dashboard\/$/m);
  }
});

test.runIf(SEO_INDEXING_ENABLED)("serves a sitemap containing selected public routes and no protected app routes", async () => {
  const response = await fetchAppPath("/sitemap.xml");

  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toMatch(/^application\/xml\b/);

  const body = await response.text();
  for (const [collection, pathname] of [["blog", SEEDED_BLOG_ENTRY_PATH], ["docs", SEEDED_DOCS_ENTRY_PATH]] as const) {
    const policy = contentConfig.collections[collection];
    if (isCmsFixtureSelected({ collection, pathname }) && policy.indexing === "allow" && policy.sitemap === "include") {
      expectAbsoluteLoc(body, pathname);
    }
  }
  expectAbsoluteLoc(body, API_DOCS_PATH);
  expectAbsoluteLoc(body, API_AUTH_DOCS_PATH);
  expectAbsoluteLoc(body, MCP_DOCS_PATH);
  expect(body).not.toMatch(/<loc>[^<]*(?:\/dashboard|\/settings)[^<]*<\/loc>/);
});

test.runIf(!SEO_INDEXING_ENABLED)("keeps preview pages and discovery outputs out of the index", async () => {
  const [page, robots, sitemap] = await Promise.all([
    fetchAppPath("/", { headers: { accept: "text/html" } }),
    fetchAppPath("/robots.txt"),
    fetchAppPath("/sitemap.xml"),
  ]);

  expect(page.status).toBe(200);
  expect(page.headers.get("x-robots-tag")).toBe("noindex");
  expect(await page.text()).toMatch(/<meta[^>]+name="robots"[^>]+content="noindex/);
  expect(robots.status).toBe(200);
  const rules = await robots.text();
  expect(rules).toMatch(/^Disallow: \/$/m);
  expect(rules).not.toMatch(/^Sitemap:/m);
  expect(sitemap.status).toBe(200);
  expect(await sitemap.text()).not.toContain("<loc>");
});
