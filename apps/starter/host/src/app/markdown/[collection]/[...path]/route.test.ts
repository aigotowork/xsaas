import { beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { ContentPathResult, ContentRead } from "@xsaas/saas-server/modules/content/index.ts";
import { CACHE_TAGS } from "@xsaas/saas-cloudflare/runtime/cache.ts";

const mocks = vi.hoisted(() => ({ read: vi.fn(), docs: vi.fn(), quota: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/composition/content/index.ts", () => ({ createApplicationContentService: () => ({ readByPath: mocks.read }), createApplicationDocsReader: () => ({ resolveRoute: mocks.docs }) }));
vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", () => ({ consumeRateLimit: mocks.quota, RATE_LIMITS: { CMS_MARKDOWN_API: {} }, RateLimitError: Error }));
const { GET } = await import("./route");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.quota.mockResolvedValue({ limit: 5, remaining: 4, resetSeconds: 60, windowInSeconds: 60 });
});

function content(kind: "mdx" | "cms" = "mdx"): ContentRead {
  return { facts: {
    candidate: { source: { kind, sourceId: "source", recordId: "entry" }, contentLocale: DEFAULT_LOCALE },
    translationGroupId: "group", collection: "blog", kind: "article", publication: { state: "published" }, access: "public",
    route: { state: "served", key: { pathname: "/blog/entry", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
    title: "Entry", contentPresence: "present", seo: {},
  }, group: [], body: null, headings: [], markdown: "## Content\n\nActual text.", discovery: { markdown: "complete", search: "body", llms: "include" } };
}

function request(collection = "blog", path = ["entry"]) {
  return GET(new Request(`https://example.test/markdown/${collection}/${path.join("/")}?locale=${DEFAULT_LOCALE}&download`), { params: Promise.resolve({ collection, path }) });
}

test("serves MDX text and download headers from the neutral read without CMS data", async () => {
  mocks.read.mockResolvedValue({ kind: "found", value: content() });
  const response = await request();
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("text/markdown");
  expect(response.headers.get("content-disposition")).toContain("attachment");
  expect(response.headers.get("cache-tag")).toBeNull();
  expect(await response.text()).toContain("Actual text.");
});

test("rejects an unsupported text projection without caching a fake Markdown body", async () => {
  const value = content();
  value.discovery.markdown = "unsupported";
  value.markdown = undefined;
  mocks.read.mockResolvedValue({ kind: "found", value });
  const response = await request();
  expect(response.status).toBe(406);
  expect(response.headers.get("cache-control")).toBe("no-store");
});

test("returns unsupported Markdown for a readable Docs group without inventing group prose", async () => {
  const value = content("cms");
  value.facts = { ...value.facts, collection: "docs", kind: "docs-group", contentPresence: "empty",
    route: { state: "served", key: { pathname: "/docs/section", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" } };
  value.markdown = undefined;
  value.discovery = { markdown: "unsupported", search: "disabled", llms: "include" };
  mocks.docs.mockResolvedValue({ kind: "page", value });
  const response = await request("docs", ["section"]);
  expect(response.status).toBe(406);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ error: "MARKDOWN_UNAVAILABLE" });
  expect(mocks.docs).toHaveBeenCalledWith({ pathname: "/docs/section", locale: DEFAULT_LOCALE });
  expect(mocks.read).not.toHaveBeenCalled();
});

test("keeps a missing Docs route distinct from unsupported group Markdown", async () => {
  mocks.docs.mockResolvedValue({ kind: "not-found" });
  const response = await request("docs", ["missing"]);
  expect(response.status).toBe(404);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ error: "CONTENT_NOT_FOUND" });
});

test("returns an uncached service failure when the Docs reader is unavailable", async () => {
  mocks.docs.mockResolvedValue({ kind: "failure" });
  const response = await request("docs", ["unavailable"]);
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ error: "CONTENT_UNAVAILABLE" });
  expect(mocks.read).not.toHaveBeenCalled();
});

test.each<ContentPathResult>([{ kind: "not-found" }, { kind: "disabled" }, { kind: "conflict" }, { kind: "failure", source: { sourceId: "source", state: "failed", failureCode: "unavailable" } }])("preserves absence versus failure: $kind", async (result) => {
  mocks.read.mockResolvedValue(result);
  const response = await request();
  expect(response.status).toBe(result.kind === "not-found" || result.kind === "disabled" ? 404 : 503);
  expect(response.headers.get("cache-control")).toBe("no-store");
});

test("keeps the CMS invalidation tag on a neutral CMS result", async () => {
  mocks.read.mockResolvedValue({ kind: "found", value: content("cms") });
  const response = await request();
  expect(response.headers.get("cache-tag")).toBe(CACHE_TAGS.cmsCollection("blog"));
});

test.each([301, 302, 307, 308])("preserves moved Docs status %s through the reader resolver", async (status) => {
  mocks.docs.mockResolvedValue({ kind: "redirect", pathname: "/docs/new", status });
  const response = await request("docs", ["old"]);
  expect(response.status).toBe(status);
  expect(response.headers.get("location")).toBe("/docs/new.md?download");
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(mocks.read).not.toHaveBeenCalled();
});

test.each([301, 302, 307, 308] as const)("preserves Blog alias status %s", async (status) => {
  const value = content();
  value.facts.route = { state: "redirect", key: { pathname: "/blog/old", locale: DEFAULT_LOCALE }, target: "/blog/new", status };
  mocks.read.mockResolvedValue({ kind: "found", value });
  const response = await request("blog", ["old"]);
  expect(response.status).toBe(status);
  expect(response.headers.get("location")).toBe("/blog/new.md?download");
  expect(response.headers.get("cache-control")).toBe("no-store");
});
