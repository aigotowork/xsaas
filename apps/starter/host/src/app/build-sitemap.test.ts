import { beforeEach, describe, expect, test, vi } from "vitest";
import { createAppRscRequestHandler } from "vinext/server/app-rsc-handler";
// Vinext does not export this native helper; keep its installed source in the regression scenario.
import { handleMetadataRouteRequest } from "../../../../../node_modules/vinext/dist/server/metadata-route-response.js";

import { CMS_DATA_CACHE_TTL } from "@xsaas/saas-server/runtime/policy/cache/data-cache.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import type { DirectorySnapshot, PageFacts } from "@xsaas/saas-server/modules/seo/pages/index.ts";
import type { SeoContext } from "@xsaas/saas-server/modules/seo/policy/index.ts";

const { readPublicDirectoryBasis, setCacheScope } = vi.hoisted(() => ({
  readPublicDirectoryBasis: vi.fn(), setCacheScope: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/composition/seo/index.ts", () => ({ createApplicationSeoPageService: () => ({ readPublicDirectoryBasis }) }));
vi.mock("@xsaas/saas-cloudflare/runtime/cache.ts", async () => ({
  ...await import("@xsaas/saas-server/runtime/policy/cache/cache-tags.ts"), setCacheScope,
}));

const { buildSitemap } = await import("./build-sitemap");
const { buildSitemapArtifact } = await import("@xsaas/saas-server/modules/seo/output/index.ts");
const { CACHE_TAGS } = await import("@xsaas/saas-server/runtime/policy/cache/cache-tags.ts");

function basis(): { directory: DirectorySnapshot; context: SeoContext } {
  const page: PageFacts = {
    candidate: { source: { kind: "code", sourceId: "site", recordId: "privacy" }, contentLocale: DEFAULT_LOCALE },
    translationGroupId: "privacy", collection: "site", kind: "static",
    publication: { state: "published" }, access: "public",
    route: { state: "served", key: { pathname: "/privacy", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
    title: "Privacy", contentPresence: "present", seo: {},
  };
  return {
    directory: {
      collectedAt: "2026-11-01T00:00:00.000Z", configurationRevision: "configuration", contentRelease: "release",
      audience: "public", completeness: "complete", pages: [page],
      sources: [{ sourceId: "site", state: "complete" }], conflicts: [], diagnostics: [],
    },
    context: {
      canonicalSiteUrl: "https://example.com/base", evaluatedAt: "2026-11-01T00:00:00.000Z",
      environment: "production", productionIndexingEnabled: true,
      enabledLocales: ENABLED_LOCALES, defaultLocale: DEFAULT_LOCALE,
      sources: [{ sourceId: "site", enabled: true }], conflictedKeys: [], collections: [],
      defaults: { siteName: "Example", title: "Example", titleTemplate: "%s | Example" },
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  readPublicDirectoryBasis.mockResolvedValue(basis());
});

describe("sitemap native wiring", () => {
  test("reads one public basis and returns the actual policy artifact behind existing cache tags", async () => {
    const input = basis();
    readPublicDirectoryBasis.mockResolvedValue(input);
    const expected = buildSitemapArtifact(input);
    if (expected.state !== "ready") {
      throw new Error("Expected a ready sitemap");
    }

    expect(await buildSitemap()).toEqual(expected.entries);
    expect(readPublicDirectoryBasis).toHaveBeenCalledExactlyOnceWith();
    expect(setCacheScope).toHaveBeenCalledExactlyOnceWith({ tags: [CACHE_TAGS.SITEMAP], ttl: CMS_DATA_CACHE_TTL });
  });

  test("throws typed failure details for the Worker instead of returning a partial or empty success", async () => {
    const input = basis();
    input.directory.completeness = "incomplete";
    input.directory.sources = [{ sourceId: "site", state: "failed", failureCode: "unavailable" }];
    readPublicDirectoryBasis.mockResolvedValue(input);

    await expect(buildSitemap()).rejects.toMatchObject({
      message: expect.stringContaining("Sitemap unavailable: directory-incomplete"),
      cause: { state: "unavailable", code: "directory-incomplete", retryable: true, sources: input.directory.sources },
    });
    expect(readPublicDirectoryBasis).toHaveBeenCalledTimes(1);
  });

  test("propagates provider errors and retries through a new call without retaining a failed empty snapshot", async () => {
    const error = new Error("source unavailable");
    readPublicDirectoryBasis.mockRejectedValueOnce(error);

    await expect(buildSitemap()).rejects.toBe(error);
    expect(await buildSitemap()).not.toEqual([]);
    expect(readPublicDirectoryBasis).toHaveBeenCalledTimes(2);
  });

  test("returns a complete empty sitemap when the deployment policy disables indexing", async () => {
    const input = basis();
    input.context.productionIndexingEnabled = false;
    readPublicDirectoryBasis.mockResolvedValue(input);

    expect(await buildSitemap()).toEqual([]);
  });

  test("Vinext propagates sitemap generation failure out of its request handler", async () => {
    const input = basis();
    input.directory.completeness = "incomplete";
    readPublicDirectoryBasis.mockResolvedValue(input);
    const handler = createAppRscRequestHandler({
      basePath: "", buildId: "test", draftModeSecret: "test",
      configHeaders: [], configRedirects: [], configRewrites: { beforeFiles: [], afterFiles: [], fallback: [] },
      clearRequestContext: vi.fn(), registerCacheAdapters: vi.fn(), setNavigationContext: vi.fn(),
      isDev: false, trailingSlash: false, i18nConfig: null, staticParamsMap: {},
      hasInterceptionId: () => false, matchRoute: () => null, publicFiles: new Set(),
      renderNotFound: async () => new Response(null, { status: 404 }),
      dispatchMatchedPage: async () => new Response(null, { status: 404 }),
      dispatchMatchedRouteHandler: async () => new Response(null, { status: 404 }),
      isMetadataRoute: (pathname) => pathname === "/sitemap.xml",
      handleMetadataRouteRequest: (cleanPathname) => handleMetadataRouteRequest({
        cleanPathname, makeThenableParams: (params) => params,
        metadataRoutes: [{
          type: "sitemap", isDynamic: true, module: { default: buildSitemap },
          filePath: "src/app/sitemap.ts", routePrefix: "/", routeSegments: [],
          servedUrl: "/sitemap.xml", contentType: "application/xml",
        }],
      }),
    });

    await expect(handler(new Request("https://example.com/sitemap.xml"), undefined)).rejects.toMatchObject({
      message: expect.stringContaining("Sitemap unavailable: directory-incomplete"),
      cause: { code: "directory-incomplete" },
    });
  });
});
