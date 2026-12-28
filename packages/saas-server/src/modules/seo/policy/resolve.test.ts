/** @aiPurpose Verify SEO restrictions, canonical targets and genuine language relationships. */
import { describe, expect, test, vi } from "vitest";

import { LOCAL_HOSTNAMES } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { absoluteLocalizedUrl } from "@xsaas/i18n/absolute-localized-url.ts";

import type { PageFacts } from "../pages/contracts";
import type { SeoContext, SeoReason } from "./contracts";
import { resolveDirectorySeo, resolvePageSeo } from "./resolve";

vi.mock("server-only", () => ({}));

const SECOND_LOCALE = LOCALES.find((locale) => locale !== DEFAULT_LOCALE) ?? DEFAULT_LOCALE;
const THIRD_LOCALE = LOCALES.find((locale) => locale !== DEFAULT_LOCALE && locale !== SECOND_LOCALE) ?? DEFAULT_LOCALE;
const CONTEXT: SeoContext = {
  canonicalSiteUrl: "https://example.test/base",
  evaluatedAt: "2026-11-01T00:00:00.000Z",
  environment: "production", productionIndexingEnabled: true,
  enabledLocales: LOCALES, defaultLocale: DEFAULT_LOCALE,
  sources: [{ sourceId: "fixture", enabled: true }], conflictedKeys: [],
  collections: [{ collection: "guides", indexing: "allow", sitemap: "include" }],
  defaults: {
    title: "Default title", titleTemplate: "%s | Fixture", siteName: "Fixture",
    description: "Default description", twitterCreator: "@fixture",
    socialImage: { url: "https://example.test/default.png", alt: "Default" },
  },
};

function page(overrides: Partial<PageFacts> = {}): PageFacts {
  return {
    candidate: { source: { kind: "mdx", sourceId: "fixture", recordId: "guide" }, contentLocale: DEFAULT_LOCALE },
    translationGroupId: "fixture:guide", collection: "guides", kind: "docs-article",
    publication: { state: "published" }, access: "public",
    route: { state: "served", key: { pathname: "/docs/start", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
    title: "Start", description: "Read the guide", contentPresence: "unknown", seo: {}, ...overrides,
  };
}

function translated({ locale, pathname, overrides = {} }: {
  locale: Locale; pathname: string; overrides?: Partial<PageFacts>;
}): PageFacts {
  const original = page();
  return page({
    candidate: { ...original.candidate, contentLocale: locale },
    route: { state: "served", key: { pathname, locale }, contentLocale: locale, rendition: "real" },
    ...overrides,
  });
}

function resolve({ facts = page(), context = CONTEXT, group = [facts] }: {
  facts?: PageFacts; context?: SeoContext; group?: readonly PageFacts[];
} = {}) {
  return resolvePageSeo({ page: facts, group, context });
}

function codes(reasons: readonly SeoReason[]) {
  return reasons.map((reason) => reason.code);
}

function url({ pathname = "/docs/start", locale = DEFAULT_LOCALE }: { pathname?: string; locale?: Locale } = {}) {
  return absoluteLocalizedUrl({ pathname, locale, baseUrl: CONTEXT.canonicalSiteUrl });
}

describe("SEO policy caps and evidence", () => {
  test("unknown article evidence and even a known empty article retain the same policy", () => {
    for (const contentPresence of ["unknown", "empty", "present"] as const) {
      expect(resolve({ facts: page({ contentPresence }) })).toMatchObject({
        indexable: true, includeInSitemap: true, canonical: url(), lastModified: undefined,
        indexReasons: [{ code: "eligible", origin: "page" }],
      });
    }
  });

  test.each(["listing", "tag", "author", "docs-group", "search"] as const)("only proven empty %s gets content.empty", (kind) => {
    expect(codes(resolve({ facts: page({ kind, contentPresence: "empty" }) }).indexReasons)).toContain("content.empty");
    expect(codes(resolve({ facts: page({ kind, contentPresence: "unknown" }) }).indexReasons)).not.toContain("content.empty");
  });

  test("page sitemap exclusion permits indexing and collection caps cannot be overridden", () => {
    const excluded = resolve({ facts: page({ seo: { sitemap: "exclude" } }) });
    expect(excluded).toMatchObject({ indexable: true, includeInSitemap: false, robots: { index: true, follow: true } });
    expect(codes(excluded.sitemapReasons)).toEqual(["policy.sitemap_exclude"]);
    const capped = resolve({
      facts: page({ seo: { indexing: "allow", sitemap: "include" } }),
      context: { ...CONTEXT, collections: [{ collection: "guides", indexing: "deny", sitemap: "exclude" }] },
    });
    expect(capped).toMatchObject({ indexable: false, includeInSitemap: false, robots: { index: false } });
    expect(codes(capped.sitemapReasons)).toEqual(["collection.noindex", "collection.sitemap_exclude"]);
    expect(resolve({ facts: page({ seo: { sitemap: "include" } }), context: {
      ...CONTEXT, collections: [{ collection: "guides", indexing: "allow", sitemap: "exclude" }],
    } })).toMatchObject({ indexable: true, includeInSitemap: false, robots: { index: true } });
  });

  test("every applicable restriction survives in stable order", () => {
    const facts = page({ publication: { state: "scheduled", scheduledAt: "2020-01-01T00:00:00.000Z" }, access: "preview", seo: { indexing: "deny", sitemap: "exclude" } });
    const result = resolve({ facts, context: { ...CONTEXT, environment: "preview", sources: [] } });
    expect(codes(result.indexReasons)).toEqual(["environment.noindex", "source.disabled", "publication.scheduled", "access.restricted", "policy.noindex"]);
    expect(codes(result.sitemapReasons)).toEqual([...codes(result.indexReasons), "policy.sitemap_exclude"]);
    expect(result.canonical).toBeUndefined();
  });

  test.each(["preview", "development"] as const)("%s is noindex regardless of the configured host", (environment) => {
    expect(resolve({ context: { ...CONTEXT, environment } }).robots.index).toBe(false);
  });

  test("production needs its explicit indexing switch", () => {
    expect(resolve({ context: { ...CONTEXT, productionIndexingEnabled: false } }).indexable).toBe(false);
  });

  test.each(["draft", "archived"] as const)("%s cannot be made eligible by page allow", (state) => {
    const result = resolve({ facts: page({ publication: { state }, seo: { indexing: "allow", sitemap: "include" } }) });
    expect(result).toMatchObject({ indexable: false, includeInSitemap: false, canonical: undefined });
  });

  test("valid later pages self canonicalize and stay out of sitemap", () => {
    const result = resolve({ facts: page({ pagination: { page: 2, totalPages: 3 } }) });
    expect(result).toMatchObject({ canonical: url(), indexable: true, includeInSitemap: false });
    expect(codes(result.sitemapReasons)).toEqual(["pagination.not_first"]);
  });

  test.each([0, 1.5, 4, Number.NaN])("invalid page number %s cannot publish an empty canonical page", (number) => {
    expect(resolve({ facts: page({ pagination: { page: number, totalPages: 3 } }) })).toMatchObject({ indexable: false, canonical: undefined });
  });
});

describe("canonical and query relationships", () => {
  test("external canonical consolidates indexing while retaining crawl signals", () => {
    const result = resolve({ facts: page({ seo: { canonical: { url: "https://publisher.test/original", reason: "Licensed republication" } } }) });
    expect(result).toMatchObject({ indexable: false, includeInSitemap: false, robots: { index: true, follow: true }, languages: {} });
    expect(codes(result.indexReasons)).toEqual(["canonical.other"]);
  });

  test("equivalent normalized self override remains indexable and preserves the deployment base path", () => {
    const result = resolve({ facts: page({ seo: { canonical: { url: url().replace("https://example.test", "HTTPS://EXAMPLE.TEST:443"), reason: "Explicit self" } } }) });
    expect(result.canonical).toBe(url());
    expect(result.indexable).toBe(true);
  });

  test.each(["javascript:alert(1)", "//publisher.test/a", "https://u:p@publisher.test/a", "https://publisher.test/a#fragment", "https://publisher.test/%ZZ"])("rejects unsafe canonical %s", (target) => {
    const result = resolve({ facts: page({ seo: { canonical: { url: target, reason: "Override" } } }) });
    expect(result).toMatchObject({ canonical: undefined, indexable: false, robots: { index: false } });
    expect(result.issues).toContainEqual({ code: "url.invalid", severity: "error" });
  });

  test("internal canonical cannot target a missing page, a private page or a chain", () => {
    const original = page({ seo: { canonical: { url: url({ pathname: "/target" }), reason: "Duplicate" } } });
    const target = translated({ locale: DEFAULT_LOCALE, pathname: "/target", overrides: {
      candidate: { source: { kind: "code", sourceId: "fixture", recordId: "target" }, contentLocale: DEFAULT_LOCALE },
      translationGroupId: "fixture:target",
    } });
    expect(resolve({ facts: original }).canonical).toBeUndefined();
    expect(resolve({ facts: original, group: [original, target] }).canonical).toBe(url({ pathname: "/target" }));
    for (const restricted of [page({ ...target, access: "authenticated" }), page({ ...target, seo: { canonical: { url: "https://publisher.test/a", reason: "Other" } } })]) {
      expect(resolve({ facts: original, group: [original, restricted] }).canonical).toBeUndefined();
    }
  });

  test.each(["listing", "tag", "author", "docs-group"] as const)("ordinary canonical still rejects an empty %s target", (kind) => {
    const original = page({ seo: { canonical: { url: url({ pathname: "/target" }), reason: "Duplicate" } } });
    const target = page({
      candidate: { ...original.candidate, source: { ...original.candidate.source, recordId: "target" } },
      translationGroupId: "target", kind, contentPresence: "empty",
      route: { state: "served", key: { pathname: "/target", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
    });
    const result = resolve({ facts: original, group: [original, target] });
    expect(result.canonical).toBeUndefined();
    expect(result.issues).toContainEqual({ code: "url.invalid", severity: "error" });
  });

  test("different results omit canonical; declared equivalent queries preserve noindex", () => {
    const facts = page();
    const distinct = resolvePageSeo({ page: facts, group: [facts], context: CONTEXT, requestVariant: { kind: "distinct-results" } });
    expect(distinct).toMatchObject({ canonical: undefined, indexable: false, includeInSitemap: false, robots: { index: false } });
    const equivalent = resolvePageSeo({ page: facts, group: [facts], context: CONTEXT, requestVariant: { kind: "equivalent", canonical: facts.route.state === "served" ? facts.route.key : { pathname: "/", locale: DEFAULT_LOCALE } } });
    expect(equivalent).toMatchObject({ canonical: url(), indexable: false, robots: { index: false } });
    const redirect = resolvePageSeo({ page: facts, group: [facts], context: CONTEXT, requestVariant: { kind: "redirect", target: { pathname: "/docs/start", locale: DEFAULT_LOCALE } } });
    expect(redirect.canonical).toBeUndefined();
    expect(codes(redirect.indexReasons)).toEqual(["route.redirect", "query.variant"]);
  });

  test.each(["unmapped", "not-found", "redirect"] as const)("%s never inherits homepage canonical or languages", (state) => {
    const key = { pathname: "/missing", locale: DEFAULT_LOCALE };
    const route: PageFacts["route"] = state === "unmapped" ? { state } : state === "not-found" ? { state, key, status: 404 } : { state, key, target: "/docs/start", status: 308 };
    expect(resolve({ facts: page({ route }) })).toMatchObject({ canonical: undefined, languages: {}, indexable: false, robots: { index: false } });
  });
});

describe("real translations and directory conflicts", () => {
  test.skipIf(LOCALES.length < 2)("a fallback to a known empty group omits canonical without invalidating SEO", () => {
    const original = page({ kind: "docs-group", contentPresence: "empty" });
    const fallback = page({ ...original, route: {
      state: "served", key: { pathname: "/docs/start", locale: SECOND_LOCALE }, contentLocale: DEFAULT_LOCALE,
      rendition: "fallback", fallbackTarget: { pathname: "/docs/start", locale: DEFAULT_LOCALE },
    } });
    const [defaultResult, fallbackResult] = resolveDirectorySeo({ pages: [original, fallback], context: CONTEXT });
    expect(defaultResult).toMatchObject({ canonical: url(), indexable: false, includeInSitemap: false, robots: { index: false } });
    expect(fallbackResult).toMatchObject({ canonical: undefined, languages: {}, indexable: false, includeInSitemap: false, robots: { index: false } });
    expect(codes(fallbackResult.indexReasons)).toEqual(["translation.fallback", "content.empty"]);
    expect([...defaultResult.issues, ...fallbackResult.issues].filter((issue) => issue.severity === "error")).toEqual([]);
    expect(resolve({ facts: fallback, group: [original] })).toEqual(fallbackResult);

    for (const target of [
      { ...original, access: "authenticated" as const },
      { ...original, publication: { state: "draft" as const } },
      { ...original, seo: { indexing: "deny" as const } },
      { ...original, translationGroupId: "unrelated" },
      { ...original, kind: "listing" as const },
    ]) {
      expect(resolve({ facts: fallback, group: [target] }).issues).toContainEqual({ code: "url.invalid", severity: "error" });
    }
    for (const group of [[], [original, page({ ...original, candidate: { ...original.candidate, source: { ...original.candidate.source, recordId: "duplicate" } } })]]) {
      expect(resolve({ facts: fallback, group }).issues.some((issue) => issue.severity === "error")).toBe(true);
    }
    for (const context of [
      { ...CONTEXT, sources: [] },
      { ...CONTEXT, enabledLocales: [SECOND_LOCALE] },
      { ...CONTEXT, conflictedKeys: [{ pathname: "/docs/start", locale: DEFAULT_LOCALE }] },
      { ...CONTEXT, collections: [{ collection: "guides", indexing: "deny" as const, sitemap: "include" as const }] },
    ]) {
      expect(resolve({ facts: fallback, group: [original], context }).issues).toContainEqual({ code: "url.invalid", severity: "error" });
    }
    const mismatched = page({ ...fallback, candidate: { ...fallback.candidate, contentLocale: SECOND_LOCALE } });
    expect(resolve({ facts: mismatched, group: [original] }).issues).toContainEqual({ code: "language.group_conflict", severity: "error" });
  });

  test.skipIf(LOCALES.length < 3)("different slugs are reciprocal; fallback points to the real target and never joins", () => {
    const first = page();
    const second = translated({ locale: SECOND_LOCALE, pathname: "/docs/translated-start", overrides: { seo: { sitemap: "exclude" } } });
    const fallback = page({ route: { state: "served", key: { pathname: "/docs/start", locale: THIRD_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "fallback", fallbackTarget: { pathname: "/docs/start", locale: DEFAULT_LOCALE } } });
    const [a, b, c] = resolveDirectorySeo({ pages: [first, second, fallback], context: CONTEXT });
    const languages = { [DEFAULT_LOCALE]: url(), [SECOND_LOCALE]: url({ pathname: "/docs/translated-start", locale: SECOND_LOCALE }), "x-default": url() };
    expect(a.languages).toEqual(languages);
    expect(b.languages).toEqual(languages);
    expect(c).toMatchObject({ languages, canonical: url(), indexable: false, robots: { index: false } });
    expect(b).toMatchObject({ indexable: true, includeInSitemap: false });
    expect(a.openGraph.localeAlternates).toEqual([b.openGraph.locale]);
  });

  test.skipIf(LOCALES.length < 2)("a group published only in a nondefault language has no invented x-default", () => {
    const facts = translated({ locale: SECOND_LOCALE, pathname: "/only-here" });
    expect(resolve({ facts }).languages).toEqual({ [SECOND_LOCALE]: url({ pathname: "/only-here", locale: SECOND_LOCALE }) });
  });

  test.skipIf(LOCALES.length < 2)("single language deployments emit no hreflang and disabled locales cannot join", () => {
    const facts = page();
    const translation = translated({ locale: SECOND_LOCALE, pathname: "/translated" });
    const results = resolveDirectorySeo({ pages: [facts, translation], context: { ...CONTEXT, enabledLocales: [DEFAULT_LOCALE] } });
    expect(results[0].languages).toEqual({});
    expect(results[1]).toMatchObject({ languages: {}, indexable: false });
    expect(codes(results[1].indexReasons)).toContain("locale.disabled");
  });

  test.skipIf(LOCALES.length < 3)("noindex translations and unrelated groups do not become hreflang members", () => {
    const original = page();
    const second = translated({ locale: SECOND_LOCALE, pathname: "/translated", overrides: { seo: { indexing: "deny" } } });
    const other = translated({ locale: THIRD_LOCALE, pathname: "/unrelated", overrides: { translationGroupId: "other" } });
    expect(resolve({ facts: original, group: [original, second, other] }).languages).toEqual({ [DEFAULT_LOCALE]: url(), "x-default": url() });
  });

  test("two sources owning an encoded URL alias both fail without choosing a newer winner", () => {
    const a = page();
    const b = page({ candidate: { source: { kind: "code", sourceId: "fixture", recordId: "rival" }, contentLocale: DEFAULT_LOCALE }, translationGroupId: "other", route: { state: "served", key: { pathname: "/docs/%73tart", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" } });
    for (const result of resolveDirectorySeo({ pages: [a, b], context: CONTEXT })) {
      expect(result).toMatchObject({ indexable: false, includeInSitemap: false, canonical: undefined });
      expect(result.issues).toContainEqual({ code: "route.owner_conflict", severity: "error" });
    }
  });

  test("duplicate real language members are diagnosed even with different paths", () => {
    const a = page();
    const b = page({ candidate: { source: { kind: "mdx", sourceId: "fixture", recordId: "duplicate" }, contentLocale: DEFAULT_LOCALE }, route: { state: "served", key: { pathname: "/another-start", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" } });
    const results = resolveDirectorySeo({ pages: [a, b], context: CONTEXT });
    expect(results.every((result) => !result.indexable)).toBe(true);
    expect(results[0].issues).toContainEqual({ code: "language.group_conflict", severity: "error" });
  });

  test("page resolution can replace the same fact in its group without manufacturing a conflict", () => {
    const original = page();
    expect(resolve({ facts: { ...original, title: "Updated title" }, group: [original] })).toMatchObject({ title: "Updated title", indexable: true });
  });

  test("admin draft, private and disabled candidates do not change the published page decision", () => {
    const original = page();
    const published = resolve({ facts: original });
    const draft = page({ candidate: { ...original.candidate, source: { ...original.candidate.source, recordId: "draft" } }, publication: { state: "draft" } });
    const privatePage = page({ candidate: { ...original.candidate, source: { ...original.candidate.source, recordId: "private" } }, access: "authenticated" });
    const disabled = page({ candidate: { ...original.candidate, source: { ...original.candidate.source, sourceId: "disabled" } } });
    const [result, draftResult, privateResult, disabledResult] = resolveDirectorySeo({ pages: [original, draft, privatePage, disabled], context: CONTEXT });
    expect(result).toEqual(published);
    expect(codes(draftResult.indexReasons)).toEqual(["publication.draft"]);
    expect(codes(privateResult.indexReasons)).toEqual(["access.restricted"]);
    expect(codes(disabledResult.indexReasons)).toEqual(["source.disabled"]);
  });

  test("a fallback rendition does not claim a real page's URL ownership", () => {
    const original = page();
    const fallback = page({ route: { state: "served", key: { pathname: "/docs/start", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "fallback", fallbackTarget: { pathname: "/docs/start", locale: DEFAULT_LOCALE } } });
    const [published, fallbackResult] = resolveDirectorySeo({ pages: [original, fallback], context: CONTEXT });
    expect(published.indexable).toBe(true);
    expect(fallbackResult.indexable).toBe(false);
    expect(codes(fallbackResult.indexReasons)).toEqual(["translation.fallback"]);
  });

  test.skipIf(LOCALES.length < 2)("a real translation cannot canonicalize to another language in its own group", () => {
    const first = page({ seo: { canonical: { url: url({ locale: SECOND_LOCALE, pathname: "/translated" }), reason: "Incorrect language merge" } } });
    const second = translated({ locale: SECOND_LOCALE, pathname: "/translated" });
    const [result] = resolveDirectorySeo({ pages: [first, second], context: CONTEXT });
    expect(result).toMatchObject({ indexable: false, canonical: undefined, languages: {} });
    expect(codes(result.indexReasons)).toContain("canonical.invalid");
  });
});

describe("metadata inputs and untrusted URLs/dates", () => {
  test("title template substitution preserves literal dollar patterns in user content", () => {
    const title = "Price $& and $'";
    expect(resolve({ facts: page({ title }) }).documentTitle).toBe(`${title} | Fixture`);
  });

  test("overrides, content and site defaults supply a complete consistent projection", () => {
    const result = resolve({ facts: page({ title: "Source", seo: { title: "Chosen", description: "Chosen description", socialImage: { url: "data:image/png,x", alt: "Invalid" } }, image: { url: "https://example.test/content.png", alt: "Content" }, markdown: { pathname: "/docs/start.md" }, publishedAt: "2026-01-01T00:00:00.000Z", modified: { at: "2026-06-01", basis: "reviewed-date" } }) });
    expect(result).toMatchObject({ title: "Chosen", documentTitle: "Chosen | Fixture", description: "Chosen description", social: { title: "Chosen", description: "Chosen description", url: url(), image: { url: "https://example.test/content.png", alt: "Content" } }, twitterCreator: CONTEXT.defaults.twitterCreator, openGraph: { type: "article", siteName: CONTEXT.defaults.siteName, publishedAt: "2026-01-01T00:00:00.000Z", modifiedAt: "2026-06-01T00:00:00.000Z" }, lastModified: "2026-06-01T00:00:00.000Z", markdownAlternate: { url: url({ pathname: "/docs/start.md" }), contentType: "text/markdown" } });
    expect(result.issues).toContainEqual({ code: "social.image_invalid", severity: "warning" });
  });

  test.each(["not-a-date", "2026-02-30", "2030-01-01", "2026-01-01T25:00:00Z"])("omits invalid or future date %s without substituting now", (at) => {
    const result = resolve({ facts: page({ publishedAt: at, modified: { at, basis: "source-content" } }) });
    expect(result.lastModified).toBeUndefined();
    expect(result.openGraph.publishedAt).toBeUndefined();
    expect(result.openGraph.modifiedAt).toBeUndefined();
    expect(result.issues.filter((issue) => issue.code === "dates.untrusted")).toHaveLength(1);
  });

  test("unmapped facts and absent dates never fall back to a path or collection time", () => {
    expect(resolve({ facts: page({ route: { state: "unmapped" } }) })).toMatchObject({ key: undefined, canonical: undefined, lastModified: undefined, social: { url: undefined } });
  });

  test.each(["/../escape", "//external.test/escape", "/docs/x?query=1", "/docs/%ZZ"])("invalid route %s cannot emit public URLs", (pathname) => {
    const facts = page({ route: { state: "served", key: { pathname, locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" } });
    const result = resolve({ facts });
    expect(result).toMatchObject({ canonical: undefined, indexable: false, languages: {} });
    expect(result.issues).toContainEqual({ code: "url.invalid", severity: "error" });
  });

  test.each(["example.test", "localhost.example.test", "127.0.0.1.example.test"])("production rejects remote HTTP base %s", (hostname) => {
    expect(resolve({ context: { ...CONTEXT, canonicalSiteUrl: `http://${hostname}` } })).toMatchObject({ canonical: undefined, indexable: false });
  });

  test.each(LOCAL_HOSTNAMES)("production permits explicitly configured loopback HTTP base %s", (hostname) => {
    const context = { ...CONTEXT, canonicalSiteUrl: `http://${hostname}:18808/base` };
    const canonical = absoluteLocalizedUrl({ pathname: "/docs/start", locale: DEFAULT_LOCALE, baseUrl: context.canonicalSiteUrl });
    expect(resolve({ context })).toMatchObject({ canonical, indexable: true, includeInSitemap: true, robots: { index: true }, issues: [] });
  });

  test("loopback HTTP still requires the explicit production indexing switch", () => {
    const context = { ...CONTEXT, canonicalSiteUrl: `http://${LOCAL_HOSTNAMES[0]}:18808`, productionIndexingEnabled: false };
    const result = resolve({ context });
    expect(result).toMatchObject({ indexable: false, includeInSitemap: false, robots: { index: false } });
    expect(codes(result.indexReasons)).toEqual(["environment.noindex"]);
  });

  test("invalid markdown is omitted and missing copy falls back without invented content", () => {
    const result = resolve({ facts: page({ title: "", description: undefined, seo: { title: " ", description: " " }, markdown: { pathname: "/bad?x=1" } }), context: { ...CONTEXT, defaults: { ...CONTEXT.defaults, description: undefined } } });
    expect(result).toMatchObject({ title: CONTEXT.defaults.title, description: undefined, markdownAlternate: undefined });
    expect(result.issues.map((issue) => issue.code)).toEqual(["metadata.title_missing", "metadata.description_missing", "markdown.alternate_invalid"]);
  });
});
