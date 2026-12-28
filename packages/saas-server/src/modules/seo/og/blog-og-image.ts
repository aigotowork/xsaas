import "server-only";

import { notFound } from "next/navigation";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getValidPageNumber } from "@xsaas/saas-server/runtime/utils/get-valid-page-number.ts";
import { BLOG_COLLECTION_CACHE_TAGS, BLOG_TAG_PAGE_CACHE_TAGS, blogEntryCacheTags } from "@xsaas/saas-server/modules/cms/cache/index.ts";
import { renderOgImageWithLocalizedEyebrow } from "./translated-og-image";
import type { SeoPageService } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import type { BlogReader } from "@xsaas/saas-server/modules/content/blog/index.ts";

export async function renderBlogOgImage({ locale, kind, value, blog, seo: pages }: BlogOgInput & { blog: BlogReader; seo: Pick<SeoPageService, "resolveContentPageSeo"> }) {
  const page = kind === "post" ? getValidPageNumber({ value }) : null;
  if (kind === "post" && !page) {
    const post = await blog.readPost({ locale, slug: value ?? "" });
    const seo = await pages.resolveContentPageSeo({ page: post.facts, group: post.group });
    return renderOgImageWithLocalizedEyebrow({
      locale: post.facts.candidate.contentLocale, eyebrow: "blog", title: seo.social.title,
      description: seo.social.description, cacheTags: blogEntryCacheTags(value ?? ""),
    });
  }
  const pathname = blogListingPath({ kind, value });
  const listing = await blog.readListing({ locale, pathname, page: page ?? 1 });
  if (!listing) {
    notFound();
  }
  return renderOgImageWithLocalizedEyebrow({
    locale, eyebrow: blogListingEyebrow(kind),
    title: listing.tag?.label ?? listing.author?.name ?? listing.facts.title,
    description: listing.facts.description,
    cacheTags: kind === "tag" || kind === "tags" ? BLOG_TAG_PAGE_CACHE_TAGS : BLOG_COLLECTION_CACHE_TAGS,
  });
}

function blogListingPath({ kind, value }: Pick<BlogOgInput, "kind" | "value">): string {
  return kind === "tag" ? `/blog/tags/${value}`
    : kind === "author" ? `/blog/authors/${value}`
    : kind === "tags" ? "/blog/tags" : kind === "authors" ? "/blog/authors" : "/blog";
}

function blogListingEyebrow(kind: BlogOgInput["kind"]): "tags" | "authors" | "blog" {
  return kind === "tag" || kind === "tags" ? "tags" : kind === "author" || kind === "authors" ? "authors" : "blog";
}

interface BlogOgInput {
  locale: Locale;
  kind: "blog" | "tags" | "authors" | "post" | "tag" | "author";
  value?: string;
}
