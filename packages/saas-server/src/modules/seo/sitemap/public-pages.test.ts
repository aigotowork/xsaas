import { describe, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { DirectorySnapshot, PageFacts } from "@xsaas/saas-server/modules/seo/pages/index.ts";
const read = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
const { collectPublicPages } = await import("./public-pages");

describe("cache cleanup page paths", () => {
  test("retains noindex, unlisted and redirect paths without using SEO eligibility", async () => {
    const hidden = page("hidden");
    const redirect: PageFacts = { ...page("old"), route: { state: "redirect", key: { pathname: "/old", locale: DEFAULT_LOCALE }, target: "/new", status: 301 } };
    read.mockResolvedValue({ directory: directory([hidden, redirect]) });
    expect(await collectPublicPages({ pages: { readPublicDirectoryBasis: read } })).toEqual([{ pathname: "/hidden" }, { pathname: "/old" }]);
  });
  test("refuses a partial directory instead of claiming full cleanup", async () => {
    read.mockResolvedValue({ directory: { ...directory([]), completeness: "incomplete" } });
    await expect(collectPublicPages({ pages: { readPublicDirectoryBasis: read } })).rejects.toThrow("directory unavailable");
  });
});

function directory(pages: readonly PageFacts[]): DirectorySnapshot {
  return { pages, collectedAt: "2026-11-01T00:00:00.000Z", configurationRevision: "fixture", contentRelease: "fixture", audience: "public", completeness: "complete", sources: [], conflicts: [], diagnostics: [] };
}
function page(id: string): PageFacts {
  return {
    candidate: { source: { kind: "code", sourceId: "fixture", recordId: id }, contentLocale: DEFAULT_LOCALE },
    translationGroupId: id, collection: "static", kind: "static", publication: { state: "published" }, access: "public",
    route: { state: "served", key: { pathname: `/${id}`, locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
    title: id, contentPresence: "unknown", seo: { indexing: "deny", sitemap: "exclude" },
  };
}
