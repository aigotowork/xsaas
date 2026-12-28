import { CmsEntryTagsOverflow } from "@xsaas/app/host/src/app/[locale]/(marketing)/blog/_components/cms-entry-tags-overflow.tsx";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import type { ContentTag } from "@xsaas/saas-server/modules/content/index.ts";

type CmsTag = {
  id: string;
  name: string;
  slug: string;
  color?: string | null;
};

type CmsEntryTagsProps = {
  tags: readonly ContentTag[] | readonly { tag: CmsTag }[] | undefined;
  maxTags?: number;
  variant?: "outline" | "secondary";
  emptyText?: string;
  linkHref?: (tag: CmsTag) => string;
};

export function CmsEntryTags({
  tags,
  maxTags = 3,
  variant = "outline",
  emptyText,
  linkHref,
}: CmsEntryTagsProps) {
  const badgeClassName =
    "text-xs border shadow-sm";

  if (!tags || tags.length === 0) {
    return emptyText ? (
      <span className="text-muted-foreground text-sm">{emptyText}</span>
    ) : null;
  }

  const displayedTags = tags.slice(0, maxTags).map<CmsTag>((entry) => "tag" in entry
    ? entry.tag
    : { id: entry.id, name: entry.label, slug: entry.slug });
  const remainingCount = tags.length - maxTags;

  const renderBadge = (tag: CmsTag) => {
    const badge = (
      <Badge
        variant={variant}
        className={badgeClassName}
        style={
          tag.color
            ? variant === "outline"
              ? {
                  backgroundColor: `${tag.color}20`,
                  borderColor: tag.color,
                }
              : {
                  backgroundColor: tag.color,
                  color: "white",
                }
            : undefined
        }
      >
        {tag.name}
      </Badge>
    );

    if (linkHref) {
      return (
        <Link key={tag.id} href={linkHref(tag)}>
          {badge}
        </Link>
      );
    }

    return badge;
  };

  return (
    <>
      {displayedTags.map((tag) => (
        <span key={tag.id}>{renderBadge(tag)}</span>
      ))}
      {remainingCount > 0 && (
        <span>
          <Badge variant="outline" className={badgeClassName}>
            {variant === "secondary" ? <CmsEntryTagsOverflow count={remainingCount} /> : `+${remainingCount}`}
          </Badge>
        </span>
      )}
    </>
  );
}
