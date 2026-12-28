
import { blogAuthorDetailMessages, blogCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationBlogReader } from "@xsaas/saas-server/composition/content/blog.ts";
import "server-only";
import { notFound } from "next/navigation";
import { redirect } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getBlogCollectionMetadataPage, requireBlogCollectionPage } from "@xsaas/saas-server/modules/content/blog-pagination.ts";
import { getBlogCollectionPagePath } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import { candidateRefKey } from "@xsaas/saas-server/modules/seo/identity/index.ts";
import { BlogPaginationServer } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/blog-pagination-server.tsx";
import { BlogCard } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/blog-card.tsx";
import { BlogBackLink } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/blog-back-link.tsx";
import { JsonLd, buildBlogAuthorGraph } from "@xsaas/saas-server/modules/seo/index.ts";
import { Avatar, AvatarFallback, AvatarImage } from "@xsaas/ui/components/data-display/avatar.tsx";
import { getInitials } from "@xsaas/saas-server/runtime/utils/formatting/name-initials.ts";


interface FacetPageProps {
  params: Promise<{ locale: Locale; authorId: string; page?: string }>;
}

export async function generateMetadata({ params }: FacetPageProps) {
  const { locale, authorId, page: pageParam } = await params;
  return createApplicationBlogReader().listingMetadata({ locale, pathname: `/blog/authors/${authorId}`, page: getBlogCollectionMetadataPage({ pageParam }) });
}

export default async function FacetPage({ params }: FacetPageProps) {
  const { locale, authorId, page: pageParam } = await params;
  const pathname = `/blog/authors/${authorId}`;
  const page = requireBlogCollectionPage({ pathname, pageParam, locale });
  const [t, tCommon, listing] = await Promise.all([
    getMessages({ locale, module: blogAuthorDetailMessages }),
    getMessages({ locale, module: blogCommonMessages }),
    createApplicationBlogReader().readListing({ locale, pathname, page }),
  ]);
  if (!listing || !listing.author) {
    notFound();
  }
  const { totalCount, totalPages } = listing;
  const { author, posts: authorEntries } = listing;
  const authorName = author.name;
  const canonicalAuthorParam = author.routeParam;
  if (canonicalAuthorParam !== authorId) {
    redirect({ href: getBlogCollectionPagePath({ pathname: `/blog/authors/${canonicalAuthorParam}`, page }), locale });
  }
  const graph = await buildBlogAuthorGraph({ locale, author, page });

  return (
    <>
      <JsonLd graph={graph} />
      <div className="mx-auto max-w-7xl py-12 sm:py-16">
        <div className="mb-12">
          <BlogBackLink href="/blog/authors" label={t.backToAuthors()} />
          <div className="mt-6 flex items-center gap-5">
            <Avatar className="h-16 w-16 ring-1 ring-border sm:h-20 sm:w-20">
              {author.avatar && <AvatarImage src={author.avatar} alt={authorName} />}
              <AvatarFallback className="text-lg">
                {getInitials(authorName)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
                {authorName}
              </h1>
              <p className="mt-2 font-mono text-xs uppercase tracking-wide text-muted-foreground">
                {tCommon.postCount( { count: totalCount })}
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {authorEntries.map((entry) => (
            <BlogCard key={candidateRefKey(entry.facts.candidate)} locale={locale} entry={entry} showAuthor={false} />
          ))}
        </div>
        <BlogPaginationServer
          pathname={`/blog/authors/${canonicalAuthorParam}`}
          currentPage={page}
          totalPages={totalPages}
          locale={locale}
        />
      </div>
    </>
  )
}
