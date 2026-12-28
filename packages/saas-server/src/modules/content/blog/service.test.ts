import { beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import type { ContentCollectionResult } from "../contracts";
import { createBlogReader } from "./service";
import { contentStub, seoDependencies } from "../tests/fixtures";
import { createSeoPageService } from "@xsaas/saas-server/modules/seo/pages/index.ts";

import { makeBlogPost } from "./test-fixtures";

vi.mock("server-only", () => ({}));
const source = vi.hoisted(() => ({ listContentCollection: vi.fn(), readContentByPath: vi.fn() }));

const { readCollection: readBlogCollection, readPost: readBlogPost, readListing: readBlogListing } = createBlogReader({
  content: contentStub({ listCollection: source.listContentCollection, readByPath: source.readContentByPath }),
  seo: createSeoPageService(seoDependencies()),
});

beforeEach(() => vi.resetAllMocks());

test("an enabled empty blog renders an empty first page and no facet details", async () => {
  source.listContentCollection.mockResolvedValue({ kind: "ready", items: [], sources: [] } satisfies ContentCollectionResult);
  const page = await readBlogListing({ locale: DEFAULT_LOCALE, pathname: "/blog" });
  expect(page?.posts).toEqual([]);
  expect(page?.facts.contentPresence).toBe("empty");
  expect(await readBlogListing({ locale: DEFAULT_LOCALE, pathname: "/blog", page: 2 })).toBeNull();
  expect(await readBlogListing({ locale: DEFAULT_LOCALE, pathname: "/blog/tags/unknown" })).toBeNull();
});

test("a disabled collection is a 404; a source failure never becomes an empty page", async () => {
  source.listContentCollection.mockResolvedValue({ kind: "disabled" });
  await expect(readBlogCollection(DEFAULT_LOCALE)).rejects.toThrow("NEXT_NOT_FOUND");
  source.listContentCollection.mockResolvedValue({ kind: "failure", source: { sourceId: "files", state: "failed", failureCode: "unavailable" } });
  await expect(readBlogCollection(DEFAULT_LOCALE)).rejects.toThrow("Blog content unavailable");
});

test("missing translations never request a default-locale replacement", async () => {
  const locale = ENABLED_LOCALES.find((value) => value !== DEFAULT_LOCALE) ?? DEFAULT_LOCALE;
  source.readContentByPath.mockResolvedValue({ kind: "not-found" });
  await expect(readBlogPost({ locale, slug: "hello" })).rejects.toThrow("NEXT_NOT_FOUND");
  expect(source.readContentByPath.mock.calls).toEqual([[{ collection: "blog", pathname: "/blog/hello", locale }]]);
});

test("the body token, headings, and dates pass through from the real read contract", async () => {
  const post = makeBlogPost();
  source.readContentByPath.mockResolvedValue({ kind: "found", value: post });
  const read = await readBlogPost({ locale: DEFAULT_LOCALE, slug: "hello" });
  expect(read).toBe(post);
  expect(read.body).toEqual({ format: "mdx", token: "hello" });
  expect(read.facts.modified).toBeUndefined();
});

test("a source-declared alias redirects before rendering the body", async () => {
  const post = makeBlogPost();
  post.facts.route = { state: "redirect", key: { pathname: "/blog/old", locale: DEFAULT_LOCALE }, target: { pathname: "/blog/hello", locale: DEFAULT_LOCALE }, status: 308 };
  post.body = null;
  source.readContentByPath.mockResolvedValue({ kind: "found", value: post });
  await expect(readBlogPost({ locale: DEFAULT_LOCALE, slug: "old" })).rejects.toThrow("NEXT_REDIRECT");
});
