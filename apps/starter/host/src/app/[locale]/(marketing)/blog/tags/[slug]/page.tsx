
import { blogCommonMessages, blogTagDetailMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationBlogReader } from "@xsaas/saas-server/composition/content/blog.ts";
import "server-only";
import { notFound } from "next/navigation";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getBlogCollectionMetadataPage, requireBlogCollectionPage } from "@xsaas/saas-server/modules/content/blog-pagination.ts";
import { candidateRefKey } from "@xsaas/saas-server/modules/seo/identity/index.ts";
import { BlogPaginationServer } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/blog-pagination-server.tsx";
import { BlogCard } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/blog-card.tsx";
import { BlogBackLink } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/blog-back-link.tsx";
import { JsonLd, buildBlogTagGraph } from "@xsaas/saas-server/modules/seo/index.ts";
import { BlogEmptyState } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/blog-empty-state.tsx";


interface FacetPageProps {
  params: Promise<{ locale: Locale; slug: string; page?: string }>;
}

export async function generateMetadata({ params }: FacetPageProps) {
  const { locale, slug, page: pageParam } = await params;
  return createApplicationBlogReader().listingMetadata({ locale, pathname: `/blog/tags/${slug}`, page: getBlogCollectionMetadataPage({ pageParam }) });
}

export default async function FacetPage({ params }: FacetPageProps) {
  const { locale, slug, page: pageParam } = await params;
  const pathname = `/blog/tags/${slug}`;
  const page = requireBlogCollectionPage({ pathname, pageParam, locale });
  const [t, tCommon, listing] = await Promise.all([
    getMessages({ locale, module: blogTagDetailMessages }),
    getMessages({ locale, module: blogCommonMessages }),
    createApplicationBlogReader().readListing({ locale, pathname, page }),
  ]);
  if (!listing || !listing.tag) {
    notFound();
  }
  const { totalCount, totalPages } = listing;
  const { tag, posts: blogEntries } = listing;
  const graph = await buildBlogTagGraph({ locale, tag, posts: blogEntries, page });

  return (
    <>
      <JsonLd graph={graph} />
      <div className="mx-auto max-w-7xl py-12 sm:py-16">
        <div className="mb-12">
          <BlogBackLink href="/blog/tags" label={t.backToTags()} />
          <div className="mt-5 flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <h1 className="flex items-center gap-3 font-display text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
              {tag.label}
            </h1>
            <span className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
              {tCommon.postCount( { count: totalCount })}
            </span>
          </div>
          {tag.description && (
            <p className="mt-4 max-w-2xl text-lg leading-8 text-muted-foreground">
              {tag.description}
            </p>
          )}
        </div>

        {blogEntries.length === 0 ? (
          <BlogEmptyState message={t.empty()} />
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {blogEntries.map((entry) => (
              <BlogCard key={candidateRefKey(entry.facts.candidate)} locale={locale} entry={entry} showTags={false} />
            ))}
          </div>
        )}
        <BlogPaginationServer
          pathname={`/blog/tags/${slug}`}
          currentPage={page}
          totalPages={totalPages}
          locale={locale}
        />
      </div>
    </>
  )
}
