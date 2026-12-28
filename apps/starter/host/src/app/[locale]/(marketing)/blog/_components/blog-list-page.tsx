/** @aiPurpose Assemble a request-scoped blog listing and its SEO graph behind the public server entry. */
import "server-only";
import { blogListPageMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationBlogReader } from "@xsaas/saas-server/composition/content/blog.ts";
import { notFound } from "next/navigation";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { BLOG_BASE_PATH } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import { buildBlogListGraph, JsonLd } from "@xsaas/saas-server/modules/seo/index.ts";
import { BlogListView } from "./blog-list-view";

interface BlogListPageProps {
  page: number;
  locale: Locale;
}

export async function getBlogListPageMetadata({ page, locale }: BlogListPageProps) {
  return createApplicationBlogReader().listingMetadata({ page, locale, pathname: BLOG_BASE_PATH });
}

/** @aiPurpose Read the public listing once and preserve its not-found and graph behavior. @aiUsage Framework collection pages pass their parsed page and URL locale. */
export async function BlogListPage({ page, locale }: BlogListPageProps) {
  const [messages, listing] = await Promise.all([
    getMessages({ locale, module: blogListPageMessages }),
    createApplicationBlogReader().readListing({ locale, page, pathname: BLOG_BASE_PATH }),
  ]);
  if (!listing) {
    notFound();
  }
  const graph = await buildBlogListGraph({ locale, page, posts: listing.posts });
  return (
    <>
      <JsonLd graph={graph} />
      <BlogListView posts={listing.posts} totalPages={listing.totalPages} page={page} locale={locale} messages={messages} />
    </>
  );
}
