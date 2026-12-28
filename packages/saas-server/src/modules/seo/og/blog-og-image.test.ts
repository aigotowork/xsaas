import { beforeEach, expect, test, vi } from "vitest";
import { createSeoPageService } from "@xsaas/saas-server/modules/seo/pages/index.ts";

import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { BLOG_COLLECTION_CACHE_TAGS, BLOG_TAG_PAGE_CACHE_TAGS, blogEntryCacheTags } from "@xsaas/saas-server/modules/cms/cache/index.ts";
import { renderBlogOgImage } from "./blog-og-image";
import { createBlogReader } from "@xsaas/saas-server/modules/content/blog/index.ts";
import { contentStub, seoDependencies } from "@xsaas/saas-server/modules/content/tests/fixtures.ts";
import { BLOG_AUTHOR, BLOG_TAG, makeBlogPost } from "@xsaas/saas-server/modules/content/blog/test-fixtures.ts";

vi.mock("server-only", () => ({}));
const source = vi.hoisted(() => ({ listContentCollection: vi.fn(), readContentByPath: vi.fn() }));
const render = vi.hoisted(() => vi.fn((input: unknown) => input));
vi.mock("./translated-og-image", () => ({ renderOgImageWithLocalizedEyebrow: render }));
const seo = createSeoPageService(seoDependencies());
const blog = createBlogReader({ content: contentStub({ listCollection: source.listContentCollection, readByPath: source.readContentByPath }), seo });

beforeEach(() => vi.resetAllMocks());

test("an MDX post card uses its native title, language, description and existing entry purge handle", async () => {
  const post = makeBlogPost();
  source.readContentByPath.mockResolvedValue({ kind: "found", value: post });
  await renderBlogOgImage({ blog, seo, locale: DEFAULT_LOCALE, kind: "post", value: "hello" });
  expect(render).toHaveBeenCalledWith(expect.objectContaining({ locale: post.facts.candidate.contentLocale, title: post.facts.title, description: post.facts.description, cacheTags: blogEntryCacheTags("hello") }));
});

test("tag and author OG share their page's native identity and collection purge handles", async () => {
  source.listContentCollection.mockResolvedValue({ kind: "ready", items: [makeBlogPost()], sources: [] });
  await renderBlogOgImage({ blog, seo, locale: DEFAULT_LOCALE, kind: "tag", value: BLOG_TAG.slug });
  expect(render).toHaveBeenLastCalledWith(expect.objectContaining({ title: BLOG_TAG.label, cacheTags: BLOG_TAG_PAGE_CACHE_TAGS }));
  await renderBlogOgImage({ blog, seo, locale: DEFAULT_LOCALE, kind: "author", value: BLOG_AUTHOR.routeParam });
  expect(render).toHaveBeenLastCalledWith(expect.objectContaining({ title: BLOG_AUTHOR.name, cacheTags: BLOG_COLLECTION_CACHE_TAGS }));
});

test("article OG text uses the same resolved SEO overrides as metadata", async () => {
  const post = makeBlogPost();
  post.facts.seo = { title: "Share title", description: "Share description" };
  source.readContentByPath.mockResolvedValue({ kind: "found", value: post });
  await renderBlogOgImage({ blog, seo, locale: DEFAULT_LOCALE, kind: "post", value: "hello" });
  expect(render).toHaveBeenCalledWith(expect.objectContaining({ title: "Share title", description: "Share description" }));
});

test("an empty enabled collection still renders its index card", async () => {
  source.listContentCollection.mockResolvedValue({ kind: "ready", items: [], sources: [] });
  await renderBlogOgImage({ blog, seo, locale: DEFAULT_LOCALE, kind: "blog" });
  expect(render).toHaveBeenCalledOnce();
});

test("source failures fail closed instead of rendering a successful generic card", async () => {
  source.readContentByPath.mockResolvedValue({ kind: "failure", source: { sourceId: "files", state: "failed" } });
  await expect(renderBlogOgImage({ blog, seo, locale: DEFAULT_LOCALE, kind: "post", value: "hello" })).rejects.toThrow("Blog content unavailable");
  expect(render).not.toHaveBeenCalled();
});
