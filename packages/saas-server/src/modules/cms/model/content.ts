import type { CmsAuthor } from "./author";
import type { CmsCollectionListItem } from "./entry";
import type { CmsNavigationItem } from "./navigation";

export interface CmsContentEntry {
  id: string;
  slug: string;
  locale: string;
  status: CmsCollectionListItem["status"];
  title: string;
  seoDescription: string | null;
  publishedAt: Date | null;
  featuredImageUrl?: string | null;
  featuredImage?: { alt: string | null } | null;
  createdByUser?: Omit<CmsAuthor, "email">;
  tags?: Array<{ tag: { id: string; slug: string; name: string; description: string | null } }>;
}

export type CmsContentNavigationItem = Pick<
  CmsNavigationItem,
  "id" | "parentId" | "entryId" | "slugSegment" | "title" | "titleTranslations" | "resolvedPath" | "nodeType" | "sortOrder" | "createdAt" | "icon" | "iconColor" | "iconBody"
>;

export interface CmsContentTagLabel {
  id: string;
  locale: string;
  slug: string;
  name: string;
  description: string | null;
}

