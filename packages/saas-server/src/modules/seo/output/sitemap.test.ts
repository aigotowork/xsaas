/** @aiPurpose Verify complete sitemap publication, exclusions and Vinext XML parity. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { sitemapToXml } from "../../../../../../node_modules/vinext/dist/server/metadata-routes.js";

import { DEFAULT_LOCALE, ENABLED_LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { absoluteLocalizedUrl } from "@xsaas/i18n/absolute-localized-url.ts";
import type { DirectorySnapshot, PageFacts } from "../pages/contracts";
import type { SeoContext } from "../policy/contracts";

vi.mock("server-only", () => ({}));

const { buildSitemapArtifact } = await import("./sitemap");
const { resolveDirectorySeo } = await import("../policy/resolve");
const NON_DEFAULT_LOCALE = ENABLED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE);

function context(overrides: Partial<SeoContext> = {}): SeoContext {
  return {
    canonicalSiteUrl: "https://example.com/base",
    evaluatedAt: "2026-11-01T00:00:00.000Z",
    environment: "production", productionIndexingEnabled: true,
    enabledLocales: ENABLED_LOCALES, defaultLocale: DEFAULT_LOCALE,
    sources: [{ sourceId: "content", enabled: true }],
    conflictedKeys: [], collections: [],
    defaults: { siteName: "Example", title: "Example", titleTemplate: "%s | Example" },
    ...overrides,
  };
}

function page({ pathname = "/guide", locale = DEFAULT_LOCALE, group = "guide", ...overrides }: {
  pathname?: string; locale?: Locale; group?: string;
} & Partial<PageFacts> = {}): PageFacts {
  return {
    candidate: { source: { kind: "mdx", sourceId: "content", recordId: pathname }, contentLocale: locale },
    translationGroupId: group, collection: "docs", kind: "docs-article",
    publication: { state: "published" }, access: "public",
    route: { state: "served", key: { pathname, locale }, contentLocale: locale, rendition: "real" },
    title: "Guide", contentPresence: "unknown", seo: {},
    ...overrides,
  };
}

function directory(pages: readonly PageFacts[] = []): DirectorySnapshot {
  return {
    collectedAt: "2026-11-01T00:00:00.000Z", configurationRevision: "configuration", contentRelease: "release",
    audience: "public", completeness: "complete", pages,
    sources: [{ sourceId: "content", state: "complete" }], conflicts: [], diagnostics: [],
  };
}

afterEach(() => {
  vi.doUnmock("@xsaas/app/config/constants/seo.ts");
  vi.resetModules();
});

describe("sitemap artifact", () => {
  test.skipIf(!NON_DEFAULT_LOCALE)("emits each real language path with the same metadata decisions and its own date", () => {
    const locale = NON_DEFAULT_LOCALE!;
    const pages = [
      page({ modified: { at: "2026-01-01", basis: "reviewed-date" } }),
      page({ pathname: "/ru-men", locale, modified: { at: "2026-02-01", basis: "source-content" } }),
    ];
    const basis = { directory: directory(pages), context: context() };
    const artifact = buildSitemapArtifact(basis);
    const decisions = resolveDirectorySeo({ pages, context: basis.context });

    expect(artifact.state).toBe("ready");
    if (artifact.state !== "ready") {
      throw new Error("Expected a ready sitemap");
    }
    expect(artifact.urlCount).toBe(pages.length);
    for (const decision of decisions) {
      expect(artifact.entries.find((entry) => entry.url === decision.canonical)).toEqual({
        url: decision.canonical, lastModified: decision.lastModified,
        alternates: { languages: decision.languages },
      });
    }
    expect(artifact.entries.map((entry) => entry.url)).toEqual(
      decisions.map((decision) => decision.canonical).sort(),
    );
    expect(artifact.entries.every((entry) => entry.url.includes("/base/"))).toBe(true);
  });

  test.skipIf(!NON_DEFAULT_LOCALE)("retains content found only outside the default locale without inventing x-default", () => {
    const locale = NON_DEFAULT_LOCALE!;
    const artifact = buildSitemapArtifact({ directory: directory([page({ locale })]), context: context() });
    const url = absoluteLocalizedUrl({ pathname: "/guide", locale, baseUrl: context().canonicalSiteUrl });

    expect(artifact).toMatchObject({ state: "ready", urlCount: 1, entries: [{ url }] });
    if (artifact.state === "ready") {
      expect(artifact.entries[0].alternates?.languages).toEqual({ [locale]: url });
      expect(artifact.entries[0]).not.toHaveProperty("lastModified");
    }
  });

  test("excludes policy noindex, explicit exclusions, pagination and fallback renditions", () => {
    const pages = [
      page(),
      page({ pathname: "/hidden", group: "hidden", seo: { indexing: "deny" } }),
      page({ pathname: "/excluded", group: "excluded", seo: { sitemap: "exclude" } }),
      page({ pathname: "/guide/2", group: "guide-2", pagination: { page: 2, totalPages: 2 } }),
    ];
    if (NON_DEFAULT_LOCALE) {
      pages.push(page({
        candidate: { ...pages[0].candidate, source: { ...pages[0].candidate.source, recordId: "fallback" } },
        route: {
          state: "served", key: { pathname: "/guide", locale: NON_DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE,
          rendition: "fallback", fallbackTarget: { pathname: "/guide", locale: DEFAULT_LOCALE },
        },
      }));
    }
    expect(buildSitemapArtifact({ directory: directory(pages), context: context() })).toMatchObject({
      state: "ready", urlCount: 1,
    });
  });

  test("accepts a complete empty directory and emits policy-empty preview output", () => {
    expect(buildSitemapArtifact({ directory: directory(), context: context() })).toMatchObject({
      state: "ready", urlCount: 0, entries: [],
    });
    expect(buildSitemapArtifact({ directory: directory([page()]), context: context({ environment: "preview" }) })).toMatchObject({
      state: "ready", urlCount: 0, entries: [],
    });
  });

  test("retains real empty Docs groups in the basis while publishing only eligible articles", () => {
    const article = page();
    const group = page({ pathname: "/section", group: "section", kind: "docs-group", contentPresence: "empty" });
    const pages = [article, group];
    if (NON_DEFAULT_LOCALE) {
      pages.push(page({ pathname: "/section", locale: NON_DEFAULT_LOCALE, group: "section", kind: "docs-group", contentPresence: "empty" }));
    }
    const basis = directory(pages);
    const artifact = buildSitemapArtifact({ directory: basis, context: context() });
    expect(basis.pages).toHaveLength(pages.length);
    expect(artifact).toMatchObject({ state: "ready", urlCount: 1, entries: [{ url: absoluteLocalizedUrl({
      pathname: "/guide", locale: DEFAULT_LOCALE, baseUrl: context().canonicalSiteUrl,
    }) }] });
  });

  test("single-locale output has no hreflang map and unknown dates stay absent", () => {
    const artifact = buildSitemapArtifact({
      directory: directory([page({ modified: { at: "not-a-date", basis: "reviewed-date" } })]),
      context: context({ enabledLocales: [DEFAULT_LOCALE] }),
    });

    expect(artifact.state).toBe("ready");
    if (artifact.state === "ready") {
      expect(artifact.entries[0]).not.toHaveProperty("alternates");
      expect(artifact.entries[0]).not.toHaveProperty("lastModified");
    }
  });

  test("rejects admin, incomplete and conflicted bases instead of publishing partial XML", () => {
    const base = directory([page()]);
    expect(buildSitemapArtifact({ directory: { ...base, audience: "admin" }, context: context() })).toMatchObject({
      state: "unavailable", code: "invalid-seo",
    });
    expect(buildSitemapArtifact({
      directory: { ...base, completeness: "incomplete", sources: [{ sourceId: "content", state: "failed", failureCode: "unavailable" }] },
      context: context(),
    })).toMatchObject({ state: "unavailable", code: "directory-incomplete", retryable: true });
    expect(buildSitemapArtifact({ directory: { ...base, completeness: "conflicted" }, context: context() })).toMatchObject({
      state: "unavailable", code: "directory-conflicted", retryable: false,
    });
  });

  test("blocks invalid URLs and undetected ownership/language conflicts without choosing a winner", () => {
    const original = page();
    const second = page({ candidate: { ...original.candidate, source: { ...original.candidate.source, recordId: "other" } } });
    for (const pages of [[page({ pathname: "/bad?query=yes" })], [original, second], [original, page({ pathname: "/other" })]]) {
      expect(buildSitemapArtifact({ directory: directory(pages), context: context() })).toMatchObject({
        state: "unavailable", code: "invalid-seo",
      });
    }
  });

  test("matches actual Vinext XML bytes for empty, bare, multilingual, Unicode and escaped paths", () => {
    for (const pages of [[], [page()], [page({ pathname: "/café&<>'\"", modified: { at: "2026-01-01", basis: "reviewed-date" } })]]) {
      for (const enabledLocales of [[DEFAULT_LOCALE], ENABLED_LOCALES]) {
        const artifact = buildSitemapArtifact({ directory: directory(pages), context: context({ enabledLocales }) });
        expect(artifact.state).toBe("ready");
        if (artifact.state === "ready") {
          expect(artifact.byteLength).toBe(new TextEncoder().encode(sitemapToXml(artifact.entries)).byteLength);
        }
      }
    }
  });

  test("enforces URL and XML byte ceilings without truncation, including the exact byte boundary", async () => {
    const basis = { directory: directory([page()]), context: context() };
    const initial = buildSitemapArtifact(basis);
    if (initial.state !== "ready") {
      throw new Error("Expected a ready sitemap");
    }
    vi.doMock("@xsaas/app/config/constants/seo.ts", async (original) => ({
      ...await original<typeof import("@xsaas/app/config/constants/seo.ts")>(), SEO_SITEMAP_MAX_URLS: 1, SEO_SITEMAP_MAX_BYTES: initial.byteLength,
    }));
    const atLimit = await import("./sitemap");
    expect(atLimit.buildSitemapArtifact(basis)).toMatchObject({ state: "ready", urlCount: 1 });
    expect(atLimit.buildSitemapArtifact({
      directory: directory([page(), page({ pathname: "/other", group: "other" })]), context: context(),
    })).toMatchObject({ state: "unavailable", code: "sitemap-capacity-exceeded" });

    vi.resetModules();
    vi.doMock("@xsaas/app/config/constants/seo.ts", async (original) => ({
      ...await original<typeof import("@xsaas/app/config/constants/seo.ts")>(), SEO_SITEMAP_MAX_BYTES: initial.byteLength - 1,
    }));
    const tooLarge = await import("./sitemap");
    expect(tooLarge.buildSitemapArtifact(basis)).toMatchObject({ state: "unavailable", code: "sitemap-capacity-exceeded" });
  });
});
