
import { blogCommonMessages, blogTagsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationBlogReader } from "@xsaas/saas-server/composition/content/blog.ts";
import "server-only"
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts"


import { BlogBackLink } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/blog-back-link.tsx"
import { BlogEmptyState } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/blog-empty-state.tsx"
import { HairlineGrid } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_layouts/hairline-grid.layout.tsx"
import { type Locale } from "@xsaas/app/config/i18n/config.ts"
import { buildBlogTagsGraph, JsonLd } from "@xsaas/saas-server/modules/seo/index.ts";


export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return createApplicationBlogReader().listingMetadata({ locale, pathname: "/blog/tags" });
}

export default async function BlogTagsPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params
  const t = await getMessages({ locale, module: blogTagsMessages })
  const tCommon = await getMessages({ locale, module: blogCommonMessages })
  const { tags: tagsWithEntries } = await createApplicationBlogReader().readCollection(locale)

  const graph = await buildBlogTagsGraph({ locale, tags: tagsWithEntries })

  return (
    <>
      <JsonLd graph={graph} />
      <div className="mx-auto max-w-7xl py-12 sm:py-16">
        <div className="mb-12">
          <BlogBackLink href="/blog" label={t.backToBlog()} />
          <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            {t.title()}
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-muted-foreground">
            {t.description()}
          </p>
        </div>

        {tagsWithEntries.length === 0 ? (
          <BlogEmptyState message={t.empty()} />
        ) : (
          <HairlineGrid count={tagsWithEntries.length}>
            {tagsWithEntries.map((tag) => (
              <Link
                key={tag.id}
                href={`/blog/tags/${tag.slug}`}
                className="group relative block bg-card p-6 transition-colors hover:bg-accent/40"
              >
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-px scale-x-0 bg-edge transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none"
                />
                <div className="flex items-center justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <h2 className="truncate font-display text-lg font-semibold text-foreground transition-colors group-hover:text-edge">
                      {tag.label}
                    </h2>
                  </div>
                  <span className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                    {tCommon.postCount( { count: tag.entryCount })}
                  </span>
                </div>
                {tag.description && (
                  <p className="mt-2.5 line-clamp-2 text-sm leading-6 text-muted-foreground">
                    {tag.description}
                  </p>
                )}
              </Link>
            ))}
          </HairlineGrid>
        )}
      </div>
    </>
  )
}
