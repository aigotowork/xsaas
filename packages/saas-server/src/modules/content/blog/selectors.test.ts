import { describe, expect, test, vi } from "vitest";
import { BLOG_POSTS_PER_PAGE } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { collectBlogPageFacts } from "./page-facts";
import { blogPostPath, selectBlogAuthors, selectBlogFacet, selectBlogTags, sortBlogPosts } from "./selectors";
import { BLOG_AUTHOR, BLOG_TAG, makeBlogPost } from "./test-fixtures";

vi.mock("server-only", () => ({}));

describe("source-neutral blog selection", () => {
  test("orders real publication instants, uses candidate identity for ties, and leaves unknown dates last", () => {
    const posts = [
      makeBlogPost({ id: "unknown" }),
      makeBlogPost({ id: "z", publishedAt: "2026-01-01T00:00:00Z" }),
      makeBlogPost({ id: "a", publishedAt: "2026-01-01T01:00:00+01:00" }),
      makeBlogPost({ id: "new", publishedAt: "2026-01-02T00:00:00Z" }),
    ];
    expect(sortBlogPosts(posts).map(blogPostPath)).toEqual(["/blog/new", "/blog/a", "/blog/z", "/blog/unknown"]);
    expect(posts[0].facts.publishedAt).toBeUndefined();
  });

  test("counts each author and tag once per post and isolates file author identities", () => {
    const other = { ...BLOG_AUTHOR, id: "other:ada", routeParam: "ada--other:ada" };
    const posts = [makeBlogPost({ authors: [BLOG_AUTHOR, BLOG_AUTHOR, other], tags: [BLOG_TAG, BLOG_TAG] }), makeBlogPost({ id: "second" })];
    expect(selectBlogAuthors(posts).map((item) => [item.routeParam, item.postCount])).toEqual([[BLOG_AUTHOR.routeParam, 2], [other.routeParam, 1]]);
    expect(selectBlogTags(posts)[0].entryCount).toBe(2);
    expect(selectBlogFacet({ posts, facet: { type: "author", routeParam: other.routeParam } })?.posts).toHaveLength(1);
    expect(selectBlogFacet({ posts, facet: { type: "author", routeParam: "missing" } })).toBeNull();
  });

  test("preserves existing raw CMS author IDs without rederiving canonical routeParam", () => {
    const author = { id: "user1", name: "Ada", routeParam: "ada--user1" };
    const result = selectBlogFacet({ posts: [makeBlogPost({ authors: [author] })], facet: { type: "author", routeParam: "user1" } });
    expect(result?.kind === "author" && result.author.routeParam).toBe(author.routeParam);
  });

  test("rejects a cross-source tag slug collision", () => {
    const posts = [makeBlogPost(), makeBlogPost({ id: "other", tags: [{ ...BLOG_TAG, id: "other:react" }] })];
    expect(() => selectBlogTags(posts)).toThrow("Blog tag route conflict");
  });

  test("derives all list, facet, and page facts from the same summaries", async () => {
    const posts = Array.from({ length: BLOG_POSTS_PER_PAGE + 1 }, (__, index) => makeBlogPost({ id: String(index) }));
    const pages = await collectBlogPageFacts({ items: posts, locale: DEFAULT_LOCALE });
    const paths = pages.flatMap((page) => page.route.state === "served" ? [page.route.key.pathname] : []);
    expect(paths).toEqual(expect.arrayContaining(["/blog", "/blog/2", "/blog/tags", "/blog/authors", "/blog/tags/react/2", `/blog/authors/${BLOG_AUTHOR.routeParam}/2`]));
    expect(paths).not.toContain("/blog/3");
    expect(pages.every((page) => page.modified === undefined && page.markdown === undefined)).toBe(true);
  });

  test("bounds derived facts before expanding author, tag and pagination pages", async () => {
    const posts = Array.from({ length: BLOG_POSTS_PER_PAGE + 1 }, (__, index) => makeBlogPost({ id: String(index) }));
    await expect(collectBlogPageFacts({ items: posts, locale: DEFAULT_LOCALE, maxPages: 3 })).rejects.toMatchObject({ cause: { code: "directory.candidate_limit_exceeded" } });
    await expect(collectBlogPageFacts({ items: [], locale: DEFAULT_LOCALE, maxPages: 3 })).resolves.toHaveLength(3);
    await expect(collectBlogPageFacts({ items: [], locale: DEFAULT_LOCALE, maxPages: 0 })).rejects.toThrow("Blog derived page limit exceeded");
  });

  test("retains empty index routes without inventing authors, tags, or numbered pages", async () => {
    const pages = await collectBlogPageFacts({ items: [], locale: DEFAULT_LOCALE });
    expect(pages.map((page) => page.route.state === "served" && page.route.key.pathname).sort()).toEqual(["/blog", "/blog/authors", "/blog/tags"]);
    expect(pages.every((page) => page.contentPresence === "empty")).toBe(true);
  });
});
