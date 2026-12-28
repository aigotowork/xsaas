
import { blogAuthorDetailMessages } from "@xsaas/app/generated/i18n/messages.ts";
import Image from "next/image"
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts"
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts"
import { formatDate } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts"
import { Avatar, AvatarFallback, AvatarImage } from "@xsaas/ui/components/data-display/avatar.tsx"
import { getInitials } from "@xsaas/saas-server/runtime/utils/formatting/name-initials.ts"
import { CmsEntryTags } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/cms-entry-tags.tsx"
import { MARKDOWN_DIRECTIVES } from "@xsaas/saas-server/modules/content/policy/markdown-directives.ts"
import type { ContentSummary } from "@xsaas/saas-server/modules/content/index.ts"
import { blogPostPath } from "@xsaas/saas-server/modules/content/blog/index.ts"

type BlogCardProps = {
  entry: ContentSummary
  locale: Locale
  showTags?: boolean
  showAuthor?: boolean
}

export async function BlogCard({ entry, locale, showTags = true, showAuthor = true }: BlogCardProps) {
  const t = await getMessages({ locale, module: blogAuthorDetailMessages })
  const author = entry.article?.authors[0]
  const authorName = author?.name || t.unknownAuthor()
  const description = entry.facts.description
  const displayDate = entry.facts.publishedAt

  return (
    <Link
      href={blogPostPath(entry)}
      className="group block h-full"
    >
      <article className="relative flex h-full flex-col overflow-hidden rounded-xl border bg-card transition-colors hover:border-edge/50">
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 z-10 h-px scale-x-0 bg-edge transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none"
        />
        {entry.facts.image?.url && (
          <div className="relative aspect-video w-full overflow-hidden border-b">
            <Image
              src={entry.facts.image?.url}
              alt={entry.facts.image?.alt || entry.facts.title}
              fill
              className="object-cover transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transform-none"
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            />
          </div>
        )}

        <div className="flex flex-1 flex-col p-6">
          {displayDate && (
            <time dateTime={displayDate} className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
              {formatDate(displayDate, locale)}
            </time>
          )}

          <h2 className="mt-3 line-clamp-2 font-display text-xl font-semibold leading-snug text-foreground transition-colors group-hover:text-edge">
            {entry.facts.title}
          </h2>

          {description && (
            <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">
              {description}
            </p>
          )}

          {showTags && entry.article?.tags && entry.article?.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              <CmsEntryTags tags={entry.article?.tags} variant="outline" />
            </div>
          )}

          {showAuthor && author && (
            <div className="mt-auto pt-5">
              <div className="flex items-center gap-2.5 border-t pt-4">
                {/* The name next to it is the author; the initials would only repeat it. */}
                <Avatar
                  aria-hidden
                  data-markdown={MARKDOWN_DIRECTIVES.skip}
                  className="h-7 w-7 flex-shrink-0"
                >
                  {author.avatar && <AvatarImage src={author.avatar} alt={authorName} />}
                  <AvatarFallback className="text-xs">
                    {getInitials(authorName)}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate text-sm text-muted-foreground">
                  {authorName}
                </span>
              </div>
            </div>
          )}
        </div>
      </article>
    </Link>
  )
}
