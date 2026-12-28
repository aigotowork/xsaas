import type { CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import type { CmsEntry } from "./entry";

export interface CmsEntryRef {
  collection: CollectionsUnion;
  slug: string;
}

export interface CmsEntryStatusRef extends CmsEntryRef {
  status: CmsEntry["status"];
}

export interface BlogListingPostCount {
  pathname: string;
  postCount: number;
}


/** The fixed page groups a CMS invalidation can name beside its entries and navigation keys. */
export const CMS_INVALIDATION_SCOPES = {
  // Every CMS cache: the admin "Clear CMS cache" action.
  ALL_CMS: "all-cms",
  // Every page that renders the site header, so every stored page.
  SITE_HEADER: "site-header",
  // The tags catalog and the tag pages under it.
  TAG_CATALOG: "tag-catalog",
} as const;

export type CmsInvalidationScope =
  typeof CMS_INVALIDATION_SCOPES[keyof typeof CMS_INVALIDATION_SCOPES];

export const CMS_INVALIDATION_SCOPE_VALUES = Object.values(CMS_INVALIDATION_SCOPES) as [
  CmsInvalidationScope,
  ...CmsInvalidationScope[],
];

/** What a write changed in its entries. The repurge payload carries it with the entries. */
export const CMS_ENTRY_CHANGES = {
  // The entry itself: its content, slug, status, or place.
  CONTENT: "content",
  // Only the tags it renders, so its collection counts, navigation, and search keep their data.
  TAGS: "tags",
} as const;

export type CmsEntryChange = typeof CMS_ENTRY_CHANGES[keyof typeof CMS_ENTRY_CHANGES];

export const CMS_ENTRY_CHANGE_VALUES = Object.values(CMS_ENTRY_CHANGES) as [
  CmsEntryChange,
  ...CmsEntryChange[],
];

