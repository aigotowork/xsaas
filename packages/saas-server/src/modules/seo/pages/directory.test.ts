/** @aiPurpose Exercise complete/partial inventories, ownership conflicts, and pre-pagination aggregation. */
import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { pageFactsSchema } from "@xsaas/saas-server/modules/seo/schemas/seo.schema.ts";
import { assemblePageDirectory, collectInvalidationPaths, selectAdminInventory, selectAdminPage, selectAdminPathChildren } from "./directory";
import type { AdminDirectoryBasis, PageFacts, SourceReadState } from "./contracts";
import type { SeoContext, SeoResolution } from "../policy/contracts";

const collectedAt = "2026-11-01T00:00:00.000Z";
const source: SourceReadState = { sourceId: "files", state: "complete" };

describe("page directory", () => {
  it("retains public noindex and sitemap-excluded pages for independent consumers", () => {
    const noindex = page({ id: "private-search", pathname: "/find", seo: { indexing: "deny" } });
    const unlisted = page({ id: "unlisted", pathname: "/unlisted", seo: { sitemap: "exclude" } });
    const draft = { ...page({ id: "draft", pathname: "/draft" }), publication: { state: "draft" as const } };
    const directory = assemble({ pages: [noindex, unlisted, draft] });
    expect(directory.completeness).toBe("complete");
    expect(directory.pages.map((value) => value.title)).toEqual([noindex.title, unlisted.title]);
    expect(directory.pages.every((value) => value.modified === undefined)).toBe(true);
  });

  it("reports all owners including encoded aliases instead of choosing the latest date", () => {
    const first = page({ id: "first", pathname: "/article" });
    const second = page({ id: "second", pathname: "/%61rticle" });
    const directory = assemble({ pages: [first, second] });
    expect(directory.completeness).toBe("conflicted");
    expect(directory.pages).toHaveLength(2);
    expect(directory.conflicts[0].candidates).toEqual([first.candidate, second.candidate]);
  });

  it("makes an unread source unknown even when the collected subset is empty", () => {
    const directory = assemble({ pages: [], sources: [{ sourceId: "files", state: "failed", failureCode: "unavailable" }] });
    const inventory = selectAdminInventory({ basis: basis(directory), query: { offset: 0, limit: 10 } });
    expect(directory.completeness).toBe("incomplete");
    expect(inventory.total).toEqual({ state: "unknown", observed: 0, reason: "incomplete" });
  });

  it("selects observed candidates from the same basis and refuses to prove absence from a partial source", () => {
    const observed = page({ id: "observed", pathname: "/docs/observed" });
    const missing = page({ id: "missing", pathname: "/docs/missing" });
    const partial = basis(assemble({ pages: [observed], audience: "admin", sources: [{ sourceId: "files", state: "failed", failureCode: "unavailable" }] }));
    expect(selectAdminPage({ basis: partial, candidate: observed.candidate })).toBe(partial.rows[0]);
    expect(() => selectAdminPage({ basis: partial, candidate: missing.candidate })).toThrow("SEO source unavailable");
    const complete = basis(assemble({ pages: [observed], audience: "admin" }));
    expect(selectAdminPage({ basis: complete, candidate: missing.candidate })).toBeNull();
  });

  it("keeps filtered totals and tree groups independent of the current candidate window", () => {
    const directory = assemble({ pages: [
      page({ id: "a", pathname: "/docs/a" }), page({ id: "b", pathname: "/docs/a/b" }),
      page({ id: "c", pathname: "/docs/c" }), page({ id: "other", pathname: "/docs-other" }),
    ] });
    const shared = basis(directory);
    const query = { offset: 0, limit: 1, pathPrefix: "/docs" };
    const inventory = selectAdminInventory({ basis: shared, query });
    expect(inventory.rows).toHaveLength(1);
    expect(inventory.filteredTotal).toEqual({ state: "known", value: 3 });
    const tree = selectAdminPathChildren({ basis: shared, parentPath: "/docs", query });
    expect(tree.totalGroups).toEqual({ state: "known", value: 2 });
    expect(tree.rows[0]).toMatchObject({ pathname: "/docs/a", directCount: { value: 1 }, descendantCount: { value: 1 } });
    expect(tree.hasMoreObserved).toBe(true);
  });

  it("retains unmapped identities in admin but does not invent a public tree path", () => {
    const unmapped: PageFacts = { ...page({ id: "unmapped", pathname: "/unused" }), route: { state: "unmapped" } };
    const directory = assemble({ pages: [unmapped], audience: "admin" });
    const tree = selectAdminPathChildren({ basis: basis(directory), parentPath: "/", query: { offset: 0, limit: 10 } });
    expect(tree.rows).toEqual([]);
    expect(tree.unassignedCount).toEqual({ state: "known", value: 1 });
  });

  it("does not turn invalid or unbounded paths into public URLs", () => {
    const invalid = page({ id: "invalid", pathname: "/docs/../secret" });
    const directory = assemble({ pages: [invalid] });
    expect(directory.pages).toEqual([]);
    expect(directory.completeness).toBe("incomplete");
    expect(directory.diagnostics[0].code).toBe("directory.invalid_facts");
  });

  it("keeps fallback target validation and unknown article content honest", () => {
    const article = page({ id: "article", pathname: "/article" });
    expect(pageFactsSchema.parse(article).contentPresence).toBe("unknown");
    const fallback = { ...article, route: { state: "served", key: { pathname: "/article", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "fallback", fallbackTarget: { pathname: "/original", locale: DEFAULT_LOCALE } } };
    expect(pageFactsSchema.parse(fallback).route).toMatchObject({ rendition: "fallback", fallbackTarget: { pathname: "/original" } });
    expect(pageFactsSchema.safeParse({ ...fallback, route: { ...fallback.route, fallbackTarget: undefined } }).success).toBe(false);
  });

  it("cleans old and unlisted pages even after their new route becomes unmapped", () => {
    const old = page({ id: "renamed", pathname: "/old", seo: { indexing: "deny", sitemap: "exclude" } });
    const after: PageFacts = { ...old, route: { state: "unmapped" } };
    expect(collectInvalidationPaths({ before: [old], after: [after], knownPaths: [{ pathname: "/older", locale: DEFAULT_LOCALE }] }))
      .toEqual([{ pathname: "/older", locale: DEFAULT_LOCALE }, { pathname: "/old", locale: DEFAULT_LOCALE }]);
  });
});

function page({ id, pathname, seo = {} }: { id: string; pathname: string; seo?: PageFacts["seo"] }): PageFacts {
  return {
    candidate: { source: { kind: "mdx", sourceId: "files", recordId: id }, contentLocale: DEFAULT_LOCALE },
    translationGroupId: id, collection: "docs", kind: "docs-article", publication: { state: "published" }, access: "public",
    route: { state: "served", key: { pathname, locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
    title: id, contentPresence: "unknown", seo,
  };
}

function assemble({ pages, sources = [source], audience = "public" }: {
  pages: readonly PageFacts[]; sources?: readonly SourceReadState[]; audience?: "public" | "admin";
}) {
  return assemblePageDirectory({ pages, sources, audience, collectedAt, configurationRevision: "fixture-config", contentRelease: "fixture-release" });
}

function basis(directory: ReturnType<typeof assemble>): AdminDirectoryBasis {
  const context: SeoContext = {
    canonicalSiteUrl: "https://example.test", evaluatedAt: collectedAt, environment: "production", productionIndexingEnabled: true,
    enabledLocales: [DEFAULT_LOCALE], defaultLocale: DEFAULT_LOCALE, sources: [], conflictedKeys: [], collections: [],
    defaults: { title: "fixture", siteName: "fixture", titleTemplate: "%s" },
  };
  return { directory, context, rows: directory.pages.map((value) => ({ page: value, seo: resolution(value), conflicts: [] })) };
}

function resolution(value: PageFacts): SeoResolution {
  return {
    candidate: value.candidate, title: value.title, documentTitle: value.title, languages: {}, indexable: true, includeInSitemap: true,
    indexReasons: [{ code: "eligible", origin: "page" }], sitemapReasons: [{ code: "sitemap.included", origin: "page" }],
    robots: { index: true, follow: true }, social: { title: value.title },
    openGraph: { type: "article", siteName: "fixture", locale: DEFAULT_LOCALE, localeAlternates: [] }, issues: [],
  };
}
