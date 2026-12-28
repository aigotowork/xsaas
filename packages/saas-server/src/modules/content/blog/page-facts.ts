
import { blogAuthorDetailmetaMessages, blogAuthorsmetaMessages, blogListPagemetaMessages, blogTagDetailmetaMessages, blogTagsmetaMessages } from "@xsaas/app/generated/i18n/messages.ts";
import "server-only";

import { SEO_DIRECTORY_MAX_CANDIDATES } from "@xsaas/app/config/constants/seo.ts";
import { BLOG_POSTS_PER_PAGE } from "@xsaas/app/config/constants.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { ContentSummary } from "../contracts";
import { selectBlogAuthors, selectBlogTags } from "./selectors";
import { getBlogCollectionPagePath, getBlogListPageCount } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import type { PageFacts } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";

export async function collectBlogPageFacts({ items, locale, maxPages = SEO_DIRECTORY_MAX_CANDIDATES }: {
  items: readonly ContentSummary[]; locale: Locale; maxPages?: number;
}): Promise<readonly PageFacts[]> {
  const [tList, tTags, tAuthors, tTag, tAuthor] = await Promise.all([
    getMessages({ locale, module: blogListPagemetaMessages }),
    getMessages({ locale, module: blogTagsmetaMessages }),
    getMessages({ locale, module: blogAuthorsmetaMessages }),
    getMessages({ locale, module: blogTagDetailmetaMessages }),
    getMessages({ locale, module: blogAuthorDetailmetaMessages }),
  ]);
  const tags = selectBlogTags(items);
  const authors = selectBlogAuthors(items);
  const pages: PageFacts[] = [];
  append(buildBlogPageFacts({ locale, pathname: "/blog/tags", title: tTags.title(), description: tTags.description(), kind: "listing", count: tags.length }));
  append(buildBlogPageFacts({ locale, pathname: "/blog/authors", title: tAuthors.title(), description: tAuthors.description(), kind: "listing", count: authors.length }));
  for (let page = 1; page <= Math.max(1, getBlogListPageCount(items.length)); page++) {
    append(buildBlogPageFacts({ locale, pathname: "/blog", title: page === 1 ? tList.title() : tList.titleWithPage( { page }), description: tList.description(), kind: "listing", count: items.length, page }));
  }
  for (const tag of tags) {
    for (let page = 1; page <= Math.max(1, getBlogListPageCount(tag.entryCount)); page++) {
      append(buildBlogPageFacts({ locale, pathname: `/blog/tags/${tag.slug}`, title: tTag.title( { name: tag.label }), description: tag.description || tTag.description( { name: tag.label }), kind: "tag", count: tag.entryCount, page, identity: `tag:${tag.id}` }));
    }
  }
  for (const author of authors) {
    for (let page = 1; page <= Math.max(1, getBlogListPageCount(author.postCount)); page++) {
      append(buildBlogPageFacts({ locale, pathname: `/blog/authors/${author.routeParam}`, title: tAuthor.title( { name: author.name }), description: tAuthor.description( { name: author.name }), kind: "author", count: author.postCount, page, image: author.avatar ? { url: author.avatar, alt: author.name } : undefined, identity: `author:${author.id}` }));
    }
  }

  function append(page: PageFacts) {
    if (pages.length >= Math.min(maxPages, SEO_DIRECTORY_MAX_CANDIDATES)) {
      throw new Error("Blog derived page limit exceeded", { cause: { code: "directory.candidate_limit_exceeded" } });
    }
    pages.push(page);
  }

  return pages;
}

function buildBlogPageFacts({ locale, pathname, title, description, kind, count, page = 1, image, identity = pathname }: BlogPageFactsInput): PageFacts {
  const routePath = getBlogCollectionPagePath({ pathname, page });
  return {
    candidate: { source: { kind: "code", sourceId: "blog-derived", recordId: routePath }, contentLocale: locale },
    translationGroupId: `blog-derived:${identity}:${page}`,
    collection: "blog", kind, publication: { state: "published" }, access: "public",
    route: { state: "served", key: { pathname: routePath, locale }, contentLocale: locale, rendition: "real" },
    title, description, image,
    contentPresence: count > 0 ? "present" : "empty",
    pagination: { page, totalPages: Math.max(1, Math.ceil(count / BLOG_POSTS_PER_PAGE)) },
    seo: {},
  };
}

interface BlogPageFactsInput {
  locale: Locale;
  pathname: string;
  title: string;
  description?: string;
  kind: "listing" | "tag" | "author";
  count: number;
  page?: number;
  image?: PageFacts["image"];
  identity?: string;
}
