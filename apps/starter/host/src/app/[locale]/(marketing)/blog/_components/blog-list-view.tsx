/** @aiPurpose Present public blog listings independently of request reads and SEO graph assembly. */
import type { BlogListPageMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { ContentSummary } from "@xsaas/saas-server/modules/content/index.ts";
import { TagIcon as Tag, TeamIcon as Users } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { candidateRefKey } from "@xsaas/saas-server/modules/seo/identity/index.ts";
import { BLOG_BASE_PATH } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import { BlogCard } from "./blog-card";
import { BlogEmptyState } from "./blog-empty-state";
import { BlogPaginationServer } from "./blog-pagination-server";

/** @aiPurpose Render populated and empty public collection states. @aiUsage Supply the reader's posts, page count and URL-locale messages; the request wrapper owns reads and JSON-LD. */
export function BlogListView({ posts: blogEntries, page, totalPages, locale, messages: t }: BlogListViewProps) {
  return (
    <>
      {/* Negative margins cancel the blog layout's horizontal padding so the
          grid backdrop bleeds full width and meets the nav with no gap. */}
      <header className="relative isolate -mx-4 overflow-hidden md:-mx-6 lg:-mx-8">
        {/* Grid lines derive from the foreground color so they read clearly in both themes. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-grid [--border:color-mix(in_oklab,var(--foreground)_13%,transparent)] mask-[radial-gradient(ellipse_80%_110%_at_30%_0%,black,transparent_90%)]"
        />
        <div className="mx-auto max-w-7xl px-4 pb-12 pt-12 md:px-6 sm:pb-14 sm:pt-16 lg:px-8">
          <h1 className="font-display text-5xl font-semibold tracking-tight text-foreground sm:text-6xl">
            {t.title()}
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-muted-foreground">
            {t.description()}
          </p>

          {/* Navigation links */}
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/blog/tags"
              className="inline-flex items-center gap-2 rounded-full border bg-background/60 px-4 py-1.5 text-sm text-muted-foreground backdrop-blur-sm transition-colors hover:border-edge/60 hover:text-edge"
            >
              <Tag className="size-3.5" strokeWidth={1.75} aria-hidden />
              {t.browseByTags()}
            </Link>
            <Link
              href="/blog/authors"
              className="inline-flex items-center gap-2 rounded-full border bg-background/60 px-4 py-1.5 text-sm text-muted-foreground backdrop-blur-sm transition-colors hover:border-edge/60 hover:text-edge"
            >
              <Users className="size-3.5" strokeWidth={1.75} aria-hidden />
              {t.browseByAuthors()}
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl pb-12 sm:pb-16">

        {blogEntries.length === 0 ? (
          <BlogEmptyState message={t.empty()} />
        ) : (
          <>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {blogEntries.map((entry) => (
                <BlogCard key={candidateRefKey(entry.facts.candidate)} locale={locale} entry={entry} />
              ))}
            </div>

            <div className="mt-14">
              <BlogPaginationServer
                pathname={BLOG_BASE_PATH}
                currentPage={page}
                totalPages={totalPages}
                locale={locale}
              />
            </div>
          </>
        )}
      </div>
    </>
  );
}

interface BlogListViewProps {
  posts: readonly ContentSummary[];
  page: number;
  totalPages: number;
  locale: Locale;
  messages: BlogListPageMessages;
}
