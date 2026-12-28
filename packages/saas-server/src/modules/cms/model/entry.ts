import type { JSONContent } from "@tiptap/core";
import type { CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CmsAuthor } from "./author";
import type { CmsMediaPickerItem } from "./media";
import type { CmsTag } from "./tag";

export const CMS_ENTRY_STATUS = {
  DRAFT: 'draft',
  PUBLISHED: 'published',
  SCHEDULED: 'scheduled',
  ARCHIVED: 'archived',
} as const;

// Type for CMS entry status
export type CmsEntryStatus = typeof CMS_ENTRY_STATUS[keyof typeof CMS_ENTRY_STATUS];

// Tuple of all CMS entry status values for use in schemas
export const cmsEntryStatusTuple = Object.values(CMS_ENTRY_STATUS) as [CmsEntryStatus, ...CmsEntryStatus[]];

export const CMS_STATUS_FILTER_ALL = "all" as const;

export type CmsStatusFilter = CmsEntryStatus | typeof CMS_STATUS_FILTER_ALL;

export const cmsStatusFilterTuple = [
  ...cmsEntryStatusTuple,
  CMS_STATUS_FILTER_ALL,
] as const satisfies readonly [CmsStatusFilter, ...CmsStatusFilter[]];

// The entry fields that get AI-translated and are therefore tracked for staleness:
// changing anything else (featured image, status, publish date) never marks a
// translation out of date. Order is the display order in the stale banner.
export const TRANSLATABLE_ENTRY_FIELDS = ["title", "seoDescription", "content"] as const;

export type TranslatableEntryField = (typeof TRANSLATABLE_ENTRY_FIELDS)[number];

// Snapshot of the canonical (default-locale) source entry's per-field content
// hashes, captured when a translation was created or last refreshed. Stored on the
// translation row so the editor can detect when the source has since drifted.
export type SourceContentHashes = Record<TranslatableEntryField, string>;

export interface CmsEntry {
  id: string;
  collection: CollectionsUnion;
  title: string;
  content: JSONContent;
  fields: Record<string, unknown>;
  slug: string;
  seoDescription: string | null;
  status: CmsEntryStatus;
  publishedAt: Date | null;
  featuredImageId: string | null;
  createdBy: string;
  locale: Locale;
  sourceContentHashes: SourceContentHashes | null;
  createdAt: Date;
  updatedAt: Date;
  updateCounter: number | null;
}

export interface CmsEntryVersion extends CmsEntryVersionSnapshot {
  id: string;
  entryId: string;
  versionNumber: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  updateCounter: number | null;
}

export interface CmsEntryVersionListItem extends CmsEntryVersion {
  createdByUser?: GetCmsCollectionResult["createdByUser"];
}

export type CmsEntryVersionSnapshot = Pick<
  CmsEntry,
  "title" | "content" | "fields" | "slug" | "seoDescription" | "status" | "publishedAt" | "featuredImageId"
>;

export type CmsEntryDraft = Pick<
  CmsEntry,
  "collection" | "slug" | "title" | "content" | "status" | "createdBy" | "locale"
> & Partial<Pick<CmsEntry, "fields" | "seoDescription" | "publishedAt" | "featuredImageId" | "sourceContentHashes">>;

export type CmsEntryPatch = Partial<
  Pick<CmsEntry, "slug" | "title" | "content" | "fields" | "seoDescription" | "status" | "publishedAt" | "featuredImageId" | "sourceContentHashes">
>;

export interface CmsIncludeRelations {
  createdByUser?: boolean;
  media?: boolean;
  tags?: boolean;
}

export type CmsEntryLocaleSnapshot = Pick<
  CmsEntry,
  "id" | "locale" | "status" | "title" | "seoDescription" | "content" | "sourceContentHashes"
>;

export type GetCmsCollectionResult = CmsEntry & {
  createdByUser?: CmsAuthor;
  featuredImage?: Omit<CmsMediaPickerItem, "createdAt"> | null;
  featuredImageUrl?: string | null;
  entryMedia?: Array<{
    id: string;
    position: number | null;
    caption: string | null;
    media: NonNullable<GetCmsCollectionResult["featuredImage"]>;
  }>;
  tags?: Array<{ tag: CmsTag }>;
};

// Collection reads omit the two large JSON columns; single-entry reads keep the full model.
export type CmsCollectionListItem = Omit<GetCmsCollectionResult, "content" | "fields">;

export interface AdminCmsEntrySummary {
  id: string;
  collection: string;
  slug: string;
  title: string;
  status: string;
  locale: string | null;
  publishedAt: Date | null;
  updatedAt: Date | null;
}

export interface AdminCmsEntryPage {
  entries: AdminCmsEntrySummary[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// `cms_entry.status` is a plain string column; guard raw DB values with this
// rather than casting, so an unexpected status is caught instead of trusted.
export function isCmsEntryStatus(value: string): value is CmsEntryStatus {
  return (cmsEntryStatusTuple as readonly string[]).includes(value);
}
