/** @aiPurpose Supply core-resolved SEO expectations for checks without template branding assumptions. */
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import type { DirectorySnapshot, PageFacts } from "../../pages/contracts";
import type { SeoContext } from "../../policy/contracts";
import { resolveDirectorySeo } from "../../policy/resolve";
import { createSeoCheckInput } from "../input";

export const TEST_CONTEXT: SeoContext = {
  canonicalSiteUrl: "https://example.test/base", evaluatedAt: "2026-11-01T00:00:00.000Z",
  environment: "production", productionIndexingEnabled: true, enabledLocales: ENABLED_LOCALES, defaultLocale: DEFAULT_LOCALE,
  sources: [{ sourceId: "fixture", enabled: true }], conflictedKeys: [],
  collections: [{ collection: "guides", indexing: "allow", sitemap: "include" }],
  defaults: { siteName: "Fixture", titleTemplate: "%s | Fixture", title: "Fixture", description: "Guide description" },
};

export function makePage(overrides: Partial<PageFacts> = {}): PageFacts {
  return {
    candidate: { source: { kind: "mdx", sourceId: "fixture", recordId: "guide" }, contentLocale: DEFAULT_LOCALE },
    translationGroupId: "fixture:guide", collection: "guides", kind: "docs-article",
    publication: { state: "published" }, access: "public", title: "Start", description: "Read the guide", seo: {}, contentPresence: "present",
    route: { state: "served", key: { pathname: "/docs/start", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
    ...overrides,
  };
}

export function makeSnapshot(pages = [makePage()]): DirectorySnapshot {
  return {
    collectedAt: TEST_CONTEXT.evaluatedAt, configurationRevision: "config-1", contentRelease: "release-1", audience: "admin", completeness: "complete",
    pages, sources: [{ sourceId: "fixture", state: "complete", revision: "fixture-1" }], conflicts: [], diagnostics: [],
  };
}

export function makeInput(pages = [makePage()]) {
  return createSeoCheckInput({ snapshot: makeSnapshot(pages), resolutions: resolveDirectorySeo({ pages, context: TEST_CONTEXT }), context: TEST_CONTEXT });
}

export function renderHtml(input = makeInput()): string {
  const seo = input.resolutions[0];
  return `<html><head><title>${seo.documentTitle}</title><meta name="description" content="${seo.description}">
    <link rel="canonical" href="${seo.canonical}">
    ${Object.entries(seo.languages).map(([language, href]) => `<link rel="alternate" hreflang="${language}" href="${href}">`).join("")}
    <meta property="og:title" content="${seo.social.title}"><meta property="og:description" content="${seo.social.description}"><meta property="og:url" content="${seo.social.url}">
    </head><body><main><h1>Start</h1><p>Read this guide.</p></main></body></html>`;
}

export function renderSitemap(input = makeInput()): string {
  return `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${input.resolutions.filter((seo) => seo.includeInSitemap).map((seo) => `<url><loc>${seo.canonical}</loc>${seo.lastModified ? `<lastmod>${seo.lastModified}</lastmod>` : ""}${Object.entries(seo.languages).map(([language, url]) => `<xhtml:link rel="alternate" hreflang="${language}" href="${url}"/>`).join("")}</url>`).join("")}</urlset>`;
}
