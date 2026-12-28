
import { clientBlogPostNotFoundMessages } from "@xsaas/app/generated/i18n/messages.ts";
import "server-only";

import type { Metadata } from "next";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { BLOG_POSTS_PER_PAGE } from "@xsaas/app/config/constants.ts";
import { ENABLED_LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { getBlogCollectionPagePath } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import { type BlogAuthor, type BlogTag, selectBlogFacet } from "./selectors";
import { isBlogPageOutOfRange, sliceBlogPage } from "@xsaas/saas-server/modules/content/blog-pagination.ts";
import { buildPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";
import type { SeoPageService } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import type { BlogReader, BlogListingInput } from "./contracts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import { collectBlogPageFacts } from "./page-facts";

import type { ContentSummary } from "../contracts";

export function createBlogListingReader({ blog, seo }: { blog: Pick<BlogReader, "readCollection">; seo: Pick<SeoPageService, "resolveContentPageSeo"> }): Pick<BlogReader, "readListing" | "listingMetadata"> {

  async function readBlogListing({ locale, pathname, page = 1 }: BlogListingInput) {
    const collection = await blog.readCollection(locale);
    let posts: readonly ContentSummary[] = collection.posts;
    let author: BlogAuthor | undefined;
    let tag: BlogTag | undefined;
    let count = posts.length;
    let canonicalPath = pathname;
    if (pathname.startsWith("/blog/tags/")) {
      const facet = selectBlogFacet({ posts, facet: { type: "tag", slug: pathname.slice("/blog/tags/".length) } });
      if (!facet || facet.kind !== "tag") {
        return null;
      }
      tag = facet.tag;
      posts = facet.posts;
      count = posts.length;
    } else if (pathname.startsWith("/blog/authors/")) {
      const facet = selectBlogFacet({ posts, facet: { type: "author", routeParam: pathname.slice("/blog/authors/".length) } });
      if (!facet || facet.kind !== "author") {
        return null;
      }
      author = facet.author;
      posts = facet.posts;
      canonicalPath = `/blog/authors/${author.routeParam}`;
      count = posts.length;
    } else if (pathname === "/blog/tags") {
      count = collection.tags.length;
    } else if (pathname === "/blog/authors") {
      count = collection.authors.length;
    }
    if (isBlogPageOutOfRange({ page, totalCount: count })) {
      return null;
    }
    const pages = await collectBlogPageFacts({ items: collection.posts, locale });
    const routePath = getBlogCollectionPagePath({ pathname: canonicalPath, page });
    const facts = pages.find((item) => item.route.state === "served" && item.route.key.pathname === routePath);
    if (!facts) {
      return null;
    }
    return {
      ...collection, posts: sliceBlogPage({ items: posts, page }), author, tag, facts,
      totalCount: count, totalPages: Math.ceil(count / BLOG_POSTS_PER_PAGE),
    };
  }

  async function getBlogListingMetadata(input: BlogListingInput) {
    const current = await readBlogListing(input);
    if (!current) {
      return getBlogMissingMetadata(input.locale);
    }
    const translations = await mapInBatches({
      items: ENABLED_LOCALES, batchSize: ENABLED_LOCALES.length,
      fn: (locale) => locale === input.locale ? Promise.resolve(current) : readBlogListing({ ...input, locale }),
    });
    const resolution = await seo.resolveContentPageSeo({ page: current.facts, group: translations.flatMap((item) => item ? [item.facts] : []) });
    return buildPageMetadata({ seo: resolution });
  }

  return { readListing: readBlogListing, listingMetadata: getBlogListingMetadata };
}

export async function getBlogMissingMetadata(locale: Locale): Promise<Metadata> {
  const t = await getMessages({ locale, module: clientBlogPostNotFoundMessages });
  return {
    title: t.title(), description: t.description(),
    alternates: { canonical: null, languages: {}, types: {} },
    openGraph: { title: t.title(), description: t.description(), images: [] },
    twitter: { card: "summary", title: t.title(), description: t.description(), images: [] },
    robots: { index: false, follow: false },
  };
}

