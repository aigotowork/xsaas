import { describe, expect, test, vi } from "vitest";
import { seoDependencies } from "@xsaas/saas-server/modules/content/tests/fixtures.ts";
import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { STATIC_PUBLIC_ROUTES } from "@xsaas/app/config/constants/public-site/public-routes.ts";
import { INDEXED_DOCS_ROUTES } from "@xsaas/app/config/constants/public-site/docs-routes.ts";
import { apiOperationPathname } from "@xsaas/saas-server/runtime/operation/reference-paths.ts";
import { FIXTURE_API_OPERATION } from "@xsaas/app/tests/fixtures/api-openapi-document.ts";

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/config/seo.ts", () => ({ SEO_INDEXING_ENABLED: true }));
vi.mock("@xsaas/i18n/translator.ts", () => ({ getStaticMetadata: vi.fn(async () => ({ title: "title", description: "description" })), getMessages: vi.fn(async () => ({ description: () => "description", title: () => "title" })) }));
const { buildDeclaredPageMetadata } = await import("./declared-page");
const { readCodePageFacts, collectCodePageFacts } = await import("@xsaas/saas-server/modules/content/sources/code.ts");
const { createSeoPageService } = await import("../pages/service");
const pages = createSeoPageService(seoDependencies());
const resolveContentPageSeo = pages.resolveContentPageSeo;

describe("declared code page metadata", () => {
  test("uses contract-derived operation facts for detail metadata and sitemap discovery", async () => {
    const pathname = apiOperationPathname(FIXTURE_API_OPERATION.operationId);
    const facts = await readCodePageFacts({ pathname, locale: DEFAULT_LOCALE });
    expect(facts?.page).toMatchObject({ title: FIXTURE_API_OPERATION.summary, description: FIXTURE_API_OPERATION.summary, markdown: { pathname: `${pathname}.md` } });
    const metadata = await buildDeclaredPageMetadata({ seo: pages, readCodePageFacts, pathname, locale: DEFAULT_LOCALE });
    expect(metadata.alternates.canonical).toBe(`${SITE_URL}${pathname}`);
    expect(metadata.robots.index).toBe(true);
    expect(await collectCodePageFacts()).toContainEqual(facts?.page);
    expect(await readCodePageFacts({ pathname: apiOperationPathname("missing-operation"), locale: DEFAULT_LOCALE })).toBeNull();
  });
  test("uses the same real declaration for metadata and sitemap eligibility", async () => {
    const excluded = STATIC_PUBLIC_ROUTES.find((route) => "seo" in route && route.seo.sitemap === "exclude");
    expect(excluded).toBeDefined();
    if (!excluded) {
      return;
    }
    const facts = await readCodePageFacts({ pathname: excluded.pathname, locale: DEFAULT_LOCALE });
    expect(facts).not.toBeNull();
    if (!facts) {
      return;
    }
    const seo = await resolveContentPageSeo(facts);
    const metadata = await buildDeclaredPageMetadata({ seo: pages, readCodePageFacts, pathname: excluded.pathname, locale: DEFAULT_LOCALE });
    expect(seo.indexable).toBe(true);
    expect(seo.includeInSitemap).toBe(false);
    expect(metadata.robots.index).toBe(true);
    expect(metadata.alternates.canonical).toBe(`${SITE_URL}${excluded.pathname}`);
    expect(metadata.title).toEqual({ absolute: seo.documentTitle });
  });

  test.each(INDEXED_DOCS_ROUTES)("resolves declared code Docs $pathname without loading a content directory", async ({ pathname }) => {
    const metadata = await buildDeclaredPageMetadata({ seo: pages, readCodePageFacts, pathname, locale: DEFAULT_LOCALE });
    expect(metadata.alternates.canonical).toBe(`${SITE_URL}${pathname}`);
    expect(metadata.robots.index).toBe(true);
  });

  test("reports an undeclared route to its caller without inventing homepage metadata", async () => {
    await expect(buildDeclaredPageMetadata({ seo: pages, readCodePageFacts, pathname: "/not-declared", locale: DEFAULT_LOCALE })).rejects.toThrow("declaration missing");
  });
});
