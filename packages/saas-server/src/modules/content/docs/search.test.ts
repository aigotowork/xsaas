import { beforeEach, describe, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { contentStub, contentDependencies, cmsGateway, fileConfig } from "../tests/fixtures";
import type { ContentSummary } from "../contracts";

const { listContentCollection, readContentByPath, loadFileContentText, searchDocsRoutes } = vi.hoisted(() => ({
  listContentCollection: vi.fn(), readContentByPath: vi.fn(), loadFileContentText: vi.fn(), searchDocsRoutes: vi.fn(),
}));
vi.mock("server-only", () => ({}));
const { createDocsSearch } = await import("./search");
const searchDocs = createDocsSearch({
  content: contentStub({ listCollection: listContentCollection, readByPath: readContentByPath }),
  config: fileConfig(), cmsEnabled: false, cms: cmsGateway(), searchRoutes: searchDocsRoutes,
  files: { ...contentDependencies().files, readText: loadFileContentText },
});

function summary(): ContentSummary {
  return {
    facts: {
      candidate: { source: { kind: "mdx", sourceId: "files", recordId: "guide" }, contentLocale: DEFAULT_LOCALE },
      translationGroupId: "guide", collection: "docs", kind: "docs-article", access: "public",
      publication: { state: "published" }, title: "Guide", description: "Setup", contentPresence: "present", seo: {},
      route: { state: "served", key: { pathname: "/docs/guide", locale: DEFAULT_LOCALE }, rendition: "real", contentLocale: DEFAULT_LOCALE },
    }, discovery: { markdown: "unsupported", search: "body", llms: "include" },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  const item = summary();
  listContentCollection.mockResolvedValue({ kind: "ready", items: [item], sources: [] });
  readContentByPath.mockResolvedValue({ kind: "found", value: { ...item, body: { format: "mdx", token: "guide" } } });
  loadFileContentText.mockResolvedValue({ markdown: null, searchText: "Configure a private gateway" });
  searchDocsRoutes.mockResolvedValue([]);
});

describe("source-neutral Docs search", () => {
  test("loads generated body text lazily and searches file content without CMS or D1", async () => {
    const result = await searchDocs({ query: "gateway", locale: DEFAULT_LOCALE });
    expect(result[0]).toMatchObject({ resolvedPath: "/docs/guide", snippet: "Configure a private gateway" });
    expect(loadFileContentText).toHaveBeenCalledWith({ token: "guide", locale: DEFAULT_LOCALE });
  });

  test("never reads draft, private or discovery-disabled bodies", async () => {
    const item = summary();
    listContentCollection.mockResolvedValue({ kind: "ready", items: [
      { ...item, facts: { ...item.facts, publication: { state: "draft" } } },
      { ...item, facts: { ...item.facts, access: "preview" } },
      { ...item, discovery: { ...item.discovery, search: "disabled" } },
    ], sources: [] });
    expect(await searchDocs({ query: "gateway", locale: DEFAULT_LOCALE })).toEqual([]);
    expect(readContentByPath).not.toHaveBeenCalled();
    expect(loadFileContentText).not.toHaveBeenCalled();
  });

  test("summary-only search never loads a body", async () => {
    const item = summary();
    listContentCollection.mockResolvedValue({ kind: "ready", items: [{ ...item, discovery: { ...item.discovery, search: "summary" } }], sources: [] });
    expect(await searchDocs({ query: "setup", locale: DEFAULT_LOCALE })).toHaveLength(1);
    expect(readContentByPath).not.toHaveBeenCalled();
  });

  test("keeps strong code route matches ahead of file matches and honors the result limit", async () => {
    searchDocsRoutes.mockResolvedValue([{ entryId: "route", title: "Gateway", slug: "api", seoDescription: null,
      resolvedPath: "/docs/api#gateway", snippet: "Gateway", isStrongMatch: true }]);
    expect(await searchDocs({ query: "gateway", locale: DEFAULT_LOCALE, limit: 1 })).toMatchObject([{ entryId: "route" }]);
  });

  test("does not treat a failed source as an empty search result", async () => {
    listContentCollection.mockResolvedValue({ kind: "failure", source: { sourceId: "files", state: "failed" } });
    await expect(searchDocs({ query: "gateway", locale: DEFAULT_LOCALE })).rejects.toThrow("source unavailable");
  });

  test("ignores punctuation without reading any source", async () => {
    expect(await searchDocs({ query: "!!!", locale: DEFAULT_LOCALE })).toEqual([]);
    expect(listContentCollection).not.toHaveBeenCalled();
  });
});
