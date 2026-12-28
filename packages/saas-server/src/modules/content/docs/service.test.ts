import { beforeEach, describe, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { contentStub, cmsGateway, emptyInventory, fileConfig } from "../tests/fixtures";
import type { ContentRead } from "../contracts";

const { readContentByPath, readContentCollectionBasis } = vi.hoisted(() => ({
  readContentByPath: vi.fn(), readContentCollectionBasis: vi.fn(),
}));
vi.mock("server-only", () => ({}));
const { createDocsReader } = await import("./service");
const config = fileConfig();
config.collections.docs.sources = [{ id: "files", kind: "mdx", root: "content/docs", mount: "/docs" }];
const docs = createDocsReader({ content: contentStub({ readByPath: readContentByPath, readCollectionBasis: readContentCollectionBasis }), config, cmsEnabled: false, cms: cmsGateway(), search: vi.fn(async () => []) });
const resolveDocsRoute = docs.resolveRoute;
const readDocsNavigation = (locale: import("@xsaas/app/config/i18n/config.ts").Locale) => docs.readNavigation({ locale });

function content(): ContentRead {
  return {
    facts: {
      candidate: { source: { kind: "mdx", sourceId: "files", recordId: "guide" }, contentLocale: DEFAULT_LOCALE },
      translationGroupId: "guide", collection: "docs", kind: "docs-article", access: "public",
      publication: { state: "published" }, title: "Guide", contentPresence: "present", seo: {},
      route: { state: "served", key: { pathname: "/docs/guide", locale: DEFAULT_LOCALE }, rendition: "real", contentLocale: DEFAULT_LOCALE },
    }, group: [], body: { format: "mdx", token: "guide" }, headings: [],
    discovery: { markdown: "unsupported", search: "summary", llms: "include" },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  readContentByPath.mockResolvedValue({ kind: "found", value: content() });
  readContentCollectionBasis.mockResolvedValue({ ...emptyInventory(), items: [content()] });
});

describe("Docs routes without CMS", () => {
  test.each([301, 302, 307, 308] as const)("preserves declared alias status %s", async (status) => {
    const value = content();
    value.facts.route = { state: "redirect", key: { pathname: "/docs/old", locale: DEFAULT_LOCALE },
      target: { pathname: "/docs/guide", locale: DEFAULT_LOCALE }, status };
    readContentByPath.mockResolvedValueOnce({ kind: "found", value });
    expect(await resolveDocsRoute({ pathname: "/docs/old", locale: DEFAULT_LOCALE })).toEqual({ kind: "redirect", pathname: "/docs/guide", status });
  });

  test("serves file bodies and navigation without loading CMS or D1", async () => {
    expect((await readDocsNavigation(DEFAULT_LOCALE)).nodes[0]?.resolvedPath).toBe("/docs/guide");
    readContentCollectionBasis.mockClear();
    const result = await resolveDocsRoute({ pathname: "/docs/guide", locale: DEFAULT_LOCALE });
    expect(result).toMatchObject({ kind: "page", value: { body: { format: "mdx", token: "guide" } } });
    expect(readContentCollectionBasis).toHaveBeenCalledOnce();
    expect(readContentByPath).toHaveBeenCalledWith({ collection: "docs", pathname: "/docs/guide", locale: DEFAULT_LOCALE,
      basis: await readContentCollectionBasis.mock.results[0].value });
    if (result.kind === "page") {
      expect(result.next?.resolvedPath).toBeDefined();
    }
  });

  test("keeps the Docs root accessible when the collection is empty or unavailable", async () => {
    readContentCollectionBasis.mockResolvedValueOnce(emptyInventory());
    expect(await resolveDocsRoute({ pathname: "/docs", locale: DEFAULT_LOCALE })).toMatchObject({ kind: "root", navigation: { state: "ready", nodes: [] } });
    readContentCollectionBasis.mockResolvedValueOnce({ ...emptyInventory(), sources: [{ sourceId: "files", state: "failed", failureCode: "unavailable" }] });
    expect(await resolveDocsRoute({ pathname: "/docs", locale: DEFAULT_LOCALE })).toMatchObject({ kind: "root", navigation: { state: "unavailable" } });
  });

  test.skipIf(ENABLED_LOCALES.length < 2)("marks missing translations as fallbacks with the real canonical target", async () => {
    const locale = ENABLED_LOCALES.find((item) => item !== DEFAULT_LOCALE)!;
    readContentByPath.mockResolvedValueOnce({ kind: "not-found" });
    const result = await resolveDocsRoute({ pathname: "/docs/guide", locale });
    expect(result).toMatchObject({ kind: "page", value: { facts: { route: {
      rendition: "fallback", contentLocale: DEFAULT_LOCALE, key: { pathname: "/docs/guide", locale },
      fallbackTarget: { pathname: "/docs/guide", locale: DEFAULT_LOCALE },
    } } } });
    expect(readContentCollectionBasis).toHaveBeenCalledOnce();
    const basis = await readContentCollectionBasis.mock.results[0].value;
    expect(readContentByPath.mock.calls).toEqual([
      [{ collection: "docs", pathname: "/docs/guide", locale, basis }],
      [{ collection: "docs", pathname: "/docs/guide", locale: DEFAULT_LOCALE, basis }],
    ]);
  });

  test("fails closed on a content conflict", async () => {
    readContentByPath.mockResolvedValueOnce({ kind: "conflict" });
    expect(await resolveDocsRoute({ pathname: "/docs/guide", locale: DEFAULT_LOCALE })).toEqual({ kind: "failure" });
  });
});
