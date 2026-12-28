
import { blogAuthorsMessages, blogCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationBlogReader } from "@xsaas/saas-server/composition/content/blog.ts";
import "server-only"
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts"


import { Avatar, AvatarFallback, AvatarImage } from "@xsaas/ui/components/data-display/avatar.tsx"
import { MARKDOWN_DIRECTIVES } from "@xsaas/saas-server/modules/content/policy/markdown-directives.ts"
import { getInitials } from "@xsaas/saas-server/runtime/utils/formatting/name-initials.ts"
import { BlogBackLink } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/blog-back-link.tsx"
import { BlogEmptyState } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/blog-empty-state.tsx"
import { HairlineGrid } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_layouts/hairline-grid.layout.tsx"
import { type Locale } from "@xsaas/app/config/i18n/config.ts"
import { buildBlogAuthorsGraph, JsonLd } from "@xsaas/saas-server/modules/seo/index.ts";


export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return createApplicationBlogReader().listingMetadata({ locale, pathname: "/blog/authors" });
}

export default async function BlogAuthorsPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params
  const t = await getMessages({ locale, module: blogAuthorsMessages })
  const tCommon = await getMessages({ locale, module: blogCommonMessages })

  const { authors } = await createApplicationBlogReader().readCollection(locale)

  const graph = await buildBlogAuthorsGraph({ locale, authors })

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

        {authors.length === 0 ? (
          <BlogEmptyState message={t.empty()} />
        ) : (
          <HairlineGrid count={authors.length}>
            {authors.map((author) => (
              <Link
                key={author.id}
                href={`/blog/authors/${author.routeParam}`}
                className="group relative block bg-card p-6 transition-colors hover:bg-accent/40"
              >
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-px scale-x-0 bg-edge transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none"
                />
                <div className="flex items-center gap-4">
                  {/* The name next to it is the author; the initials would only repeat it. */}
                  <Avatar
                    aria-hidden
                    data-markdown={MARKDOWN_DIRECTIVES.skip}
                    className="h-12 w-12 ring-1 ring-border"
                  >
                    {author.avatar && <AvatarImage src={author.avatar} alt={author.name} />}
                    <AvatarFallback>
                      {getInitials(author.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-lg font-semibold text-foreground transition-colors group-hover:text-edge">
                      {author.name}
                    </h2>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                      {tCommon.postCount( { count: author.postCount })}
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </HairlineGrid>
        )}
      </div>
    </>
  )
}
