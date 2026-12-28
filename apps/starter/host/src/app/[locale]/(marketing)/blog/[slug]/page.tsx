/** @aiPurpose Render localized blog entries and canonical numeric list routes through the existing content readers. */
import { blogPostMessages, type BlogPostMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationBlogReader } from "@xsaas/saas-server/composition/content/blog.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { notFound } from "next/navigation";
import Image from "next/image";
import type { Metadata } from "next";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link, redirect } from "@xsaas/saas-vinext/i18n/navigation.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { formatDate } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import type { ContentRead } from "@xsaas/saas-server/modules/content/index.ts";
import { ContentBody } from "@xsaas/saas-server/modules/content/rendering/index.ts";

import { getBlogMissingMetadata } from "@xsaas/saas-server/modules/content/blog/index.ts";

import { buildPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";
import { ContentTableOfContentsNav } from "@xsaas/app/host/src/app/[locale]/(marketing)/_components/content/content-table-of-contents-nav.tsx";
import { buildTableOfContentsTree } from "@xsaas/saas-server/modules/cms/rendering/index.ts";
import { buildBlogPostGraph, JsonLd } from "@xsaas/saas-server/modules/seo/index.ts";

import { Avatar, AvatarFallback, AvatarImage } from "@xsaas/ui/components/data-display/avatar.tsx";
import { getInitials } from "@xsaas/saas-server/runtime/utils/formatting/name-initials.ts";
import { BlogBackLink } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/blog-back-link.tsx";
import { cn } from "@xsaas/ui/lib/utils.ts";
import { CmsEntryTags } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/cms-entry-tags.tsx";
import { BlogListPage, getBlogListPageMetadata } from "../_components/blog-list-page";
import { getBlogPagePath } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import { getValidPageNumber } from "@xsaas/saas-server/runtime/utils/get-valid-page-number.ts";
import "@xsaas/ui/styles/content/content.styles.scss";

interface BlogPostPageProps {
  params: Promise<{ locale: Locale; slug: string }>;
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const page = getValidPageNumber({ value: slug });
  if (page) {
    return getBlogListPageMetadata({ page, locale });
  }
  const entry = await createApplicationBlogReader().findPost({ locale, slug });
  if (!entry) {
    return getBlogMissingMetadata(locale);
  }
  const pageFacts = entry.discovery.markdown === "complete" ? entry.facts : { ...entry.facts, markdown: undefined };
  const seo = await createApplicationSeoPageService().resolveContentPageSeo({ page: pageFacts, group: entry.group });
  return buildPageMetadata({ seo });
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { locale, slug } = await params;
  const page = getValidPageNumber({ value: slug });
  if (page) {
    if (slug !== String(page) || page === 1) {
      redirect({ href: getBlogPagePath({ page }), locale });
    }
    return <BlogListPage page={page} locale={locale} />;
  }
  if (/^\d+$/.test(slug)) {
    notFound();
  }
  const [entry, t] = await Promise.all([
    createApplicationBlogReader().readPost({ locale, slug }),
    getMessages({ locale, module: blogPostMessages }),
  ]);
  const tableOfContentsTree = buildTableOfContentsTree([...entry.headings]);
  const graph = await buildBlogPostGraph({ post: entry });

  return (
    <>
      <JsonLd graph={graph} />
      <div className="mx-auto max-w-6xl py-12 sm:py-16">
        <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_260px]">
          <article className="min-w-0 max-w-3xl">
            <header className="mb-10">
              <BlogBackLink href="/blog" label={t.backToBlog()} />

              <h1 className="mt-5 text-balance font-display text-4xl font-semibold leading-[1.1] tracking-tight text-foreground sm:text-5xl">
                {entry.facts.title}
              </h1>

              <BlogPostMetadata entry={entry} locale={locale} messages={t} />
            </header>

            {entry.facts.image?.url && (
              <div className="relative mb-10 aspect-video w-full overflow-hidden rounded-xl border">
                <Image
                  src={entry.facts.image?.url}
                  alt={entry.facts.image?.alt || entry.facts.title}
                  fill
                  className="object-cover"
                  priority
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 768px, 896px"
                />
              </div>
            )}

            <div className="tiptap ProseMirror blog-content">
              <ContentBody body={entry.body} />
            </div>
          </article>

          {entry.headings.length > 0 && (
            <aside className="hidden xl:block">
              <div className="sticky top-10">
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-edge">
                  {t.onThisPage()}
                </p>
                <ContentTableOfContentsNav
                  nodes={tableOfContentsTree}
                  ariaLabel={t.onThisPage()}
                />
              </div>
            </aside>
          )}
        </div>
      </div>
    </>
  )
}

function BlogPostMetadata({ entry, locale, messages: t }: { entry: ContentRead; locale: Locale; messages: BlogPostMessages }) {
  const authors = entry.article?.authors ?? [];
  const tags = entry.article?.tags ?? [];
  const publishedDate = entry.facts.publishedAt;
  const modifiedDate = entry.facts.modified?.at;
  return (
    <div className="mt-7 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        {authors.map((author) => (
          <Link key={author.id} href={`/blog/authors/${author.routeParam}`} className="group flex items-center gap-3">
            <Avatar className="h-10 w-10">
              {author.avatar && <AvatarImage src={author.avatar} alt={author.name} />}
              <AvatarFallback>{getInitials(author.name)}</AvatarFallback>
            </Avatar>
            <span className="text-sm font-medium transition-colors group-hover:text-edge">{author.name}</span>
          </Link>
        ))}

        <div
          className={cn(
            "flex flex-col font-mono text-xs uppercase tracking-wide text-muted-foreground sm:flex-row sm:items-center sm:gap-2",
            authors.length > 0 && "border-l pl-3",
          )}
        >
          {publishedDate && <time dateTime={publishedDate}>{formatDate(publishedDate, locale)}</time>}
          {modifiedDate && modifiedDate !== publishedDate && (
            <span>{t.updated( { date: formatDate(modifiedDate, locale) })}</span>
          )}
        </div>
      </div>

      {/* Tags row */}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t pt-4">
          <CmsEntryTags
            tags={tags}
            maxTags={Infinity}
            variant="outline"
            linkHref={(tag) => `/blog/tags/${tag.slug}`}
          />
        </div>
      )}
    </div>
  );
}
