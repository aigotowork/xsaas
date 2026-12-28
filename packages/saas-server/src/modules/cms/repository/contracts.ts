import type { BlogListingPostCount } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CollectionsUnion, CmsNavigationKey } from "@xsaas/app/config/cms-collections.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { AdminCmsEntrySummary, CmsCollectionListItem, CmsContentEntry, CmsContentNavigationItem, CmsContentTagLabel, CmsEntry, CmsEntryDraft, CmsEntryLocaleSnapshot, CmsEntryPatch, CmsEntryVersion, CmsEntryVersionListItem, CmsEntryVersionSnapshot, CmsEntryRef, CmsEntryStatusRef, CmsIncludeRelations, CmsMedia, CmsMediaContentEntry, CmsMediaListItem, CmsMediaPickerItem, CmsMediaPickerReference, CmsNavigationItem, CmsNavigationRedirect, CmsRelatedEntry, CmsSearchDocument, CmsSearchEntry, CmsSearchQuery, CmsSearchRow, CmsStatusFilter, CmsTag, CmsTagLocaleSibling, CmsTaggedEntry, CmsTagWithCount, GetCmsCollectionResult } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { listCmsMediaSchema, listCmsMediaForPickerSchema, updateCmsMediaSchema } from "@xsaas/saas-server/modules/cms/schemas/media.schema.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";

/** Group renames commit with the edited row; publication returns null when the revision fence loses. */
export interface CmsEntryRepo {
  findEntry(input: { id?: string; collection?: CollectionsUnion; slug?: string; locale?: Locale }): Promise<CmsEntry | undefined>;
  listGroup(input: { collection: CollectionsUnion; slug: string }): Promise<CmsEntry[]>;
  insertEntry(entry: CmsEntryDraft): Promise<CmsEntry>;
  updateEntry(input: { id: string; patch: CmsEntryPatch; renameGroup?: { collection: CollectionsUnion; fromSlug: string; toSlug: string } }): Promise<CmsEntry | null>;
  deleteEntries(input: { ids: string[] }): Promise<void>;
  addEntryTags(input: { entryId: string; tagIds: string[] }): Promise<void>;
  replaceEntryTags(input: { entryId: string; tagIds: string[] }): Promise<void>;
  readEntryTags(input: { entryId: string }): Promise<string[]>;
  publishCompareAndSet(input: { entry: CmsEntry; publishedAt?: Date; matchPublishedAt?: boolean }): Promise<CmsEntry | null>;
}

export interface CmsVersionRepo {
  listVersions(entryId: string): Promise<CmsEntryVersionListItem[]>;
  countVersions(entryId: string): Promise<number>;
  findVersion(input: { entryId: string; versionId: string }): Promise<CmsEntryVersion | undefined>;
  latestVersion(entryId: string): Promise<CmsEntryVersion | undefined>;
  deleteVersion(input: { entryId: string; versionId: string }): Promise<void>;
  restartVersionNumber(entryId: string): Promise<void>;
  appendVersions(input: { rows: Array<CmsEntryVersionSnapshot & { entryId: string; versionNumber: number; createdBy: string }> }): Promise<void>;
  versionFloor(input: { entryId: string; limit: number }): Promise<number[]>;
  pruneBelow(input: { entryId: string; floor: number }): Promise<void>;
}

export interface CmsCollectionRead {
  collectionSlug: string;
  status: CmsStatusFilter;
  includeRelations?: CmsIncludeRelations;
  locale: Locale;
  allLocales: boolean;
  limit?: number;
  offset?: number;
}

export interface CmsEntryReadRepo {
  readCollection(input: CmsCollectionRead): Promise<CmsCollectionListItem[]>;
  countCollection(input: Omit<CmsCollectionRead, "includeRelations" | "limit" | "offset">): Promise<number>;
  findById(input: { id: string; includeRelations?: CmsIncludeRelations }): Promise<GetCmsCollectionResult | null>;
  findBySlug(input: Omit<CmsCollectionRead, "allLocales" | "limit" | "offset"> & { slug: string }): Promise<GetCmsCollectionResult | null>;
  listPublishedLocales(input: { collectionSlug: string; slug: string }): Promise<string[]>;
  listLocaleSnapshots(input: { collectionSlug: string; slug: string }): Promise<CmsEntryLocaleSnapshot[]>;
  listLocaleCoverage(input: { collectionSlug: string; slugs: string[]; status: CmsStatusFilter }): Promise<Array<{ slug: string; locale: string }>>;
}

export interface CmsTagRepo {
  findTag(input: { id?: string; slug?: string; locale?: Locale; name?: string }): Promise<CmsTag | undefined>;
  insertTag(input: Pick<CmsTag, "name" | "slug" | "locale" | "createdBy"> & Partial<Pick<CmsTag, "description" | "color">>): Promise<CmsTag>;
  updateTag(input: { id: string; fields: Partial<Pick<CmsTag, "name" | "slug" | "description" | "color">> }): Promise<CmsTag | undefined>;
  renameGroup(input: { fromSlug: string; toSlug: string }): Promise<void>;
  recolorGroup(input: { slug: string; color: string }): Promise<void>;
  deleteTag(input: { id?: string; slug?: string }): Promise<void>;
}

export interface CmsTagReadRepo {
  listCanonicalTags(input: { locale: Locale; countPublishedPosts: boolean }): Promise<CmsTagWithCount[]>;
  listLabels(input: { locale: Locale }): Promise<Array<{ slug: string; name: string; description: string | null }>>;
  findById(id: string): Promise<CmsTag | undefined>;
  listLocaleSiblings(slug: string): Promise<CmsTagLocaleSibling[]>;
  listLocaleCoverage(): Promise<Array<{ slug: string; locale: Locale }>>;
  listTaggedEntries(input: { tagId: string; status: CmsStatusFilter }): Promise<CmsTaggedEntry[]>;
}

export interface CmsNavigationRepo {
  readRedirect(input: { navigationKey: CmsNavigationKey; path: string }): Promise<CmsNavigationRedirect | null>;
  readItems(input: { navigationKey: CmsNavigationKey }): Promise<CmsNavigationItem[]>;
  readLinkedEntries(input: { ids: string[]; collection: CollectionsUnion }): Promise<CmsEntry[]>;
  saveItem(input: { id: string; exists: boolean; values: Omit<CmsNavigationItem, "id" | "createdAt" | "updatedAt" | "updateCounter"> }): Promise<void>;
  removeItems(input: { ids: string[] }): Promise<void>;
  saveRedirect(input: { navigationKey: CmsNavigationKey; fromPath: string; toPath: string; now: Date }): Promise<void>;
}

export interface CmsCacheRepo {
  getAllCmsEntryRefs(): Promise<CmsEntryStatusRef[]>;
  getCmsTagGroupEntryRefs(input: { tagSlug: string }): Promise<CmsEntryRef[]>;
  getCmsEntryRefsRenderingAuthor(input: { userId: string }): Promise<CmsEntryRef[]>;
  readNavigationPaths(input: { navigationKey: CmsNavigationKey; slugs: string[] }): Promise<string[]>;
  readNavigationPagePaths(input: { navigationKeys: CmsNavigationKey[] }): Promise<string[]>;
  getBlogListingPostCounts(): Promise<BlogListingPostCount[]>;
}

export interface CmsAdminRepo {
  readEntryPage(input: { collectionSlug: CollectionsUnion; page: number; pageSize: number }): Promise<{ entries: AdminCmsEntrySummary[]; totalCount: number }>;
}

export interface CmsMediaRepo {
  listMedia(input: z.output<typeof listCmsMediaSchema>): Promise<{ media: Array<CmsMediaListItem & { usageCount: number }>; total: number }>;
  listPicker(input: z.output<typeof listCmsMediaForPickerSchema>): Promise<CmsMediaPickerItem[]>;
  findMedia(input: { mediaId: string }): Promise<CmsMedia | undefined>;
  relatedEntries(input: { mediaId: string }): Promise<CmsRelatedEntry[]>;
  contentEntries(input: { mediaId: string }): Promise<CmsMediaContentEntry[]>;
  updateMedia(input: { mediaId: string; fields: Omit<z.output<typeof updateCmsMediaSchema>, "mediaId" | "alt"> & { alt?: string | null } }): Promise<CmsMedia | undefined>;
  writeEntryContent(input: { id: string; content: CmsEntry["content"] }): Promise<void>;
  byBucketKey(input: { bucketKey: string }): Promise<CmsMediaPickerReference[]>;
  countUsage(input: { mediaId: string }): Promise<number>;
  deleteMedia(input: { mediaId: string }): Promise<void>;
  insertMedia(input: Pick<CmsMedia, "fileName" | "mimeType" | "sizeInBytes" | "bucketKey" | "uploadedBy"> & { width?: number; height?: number }): Promise<CmsMedia>;
  findMediaIds(input: { bucketKeys: string[] }): Promise<string[]>;
  clearRelationships(input: { entryId: string }): Promise<void>;
  addRelationships(input: { relationships: Array<{ entryId: string; mediaId: string; position: number }> }): Promise<void>;
}

export interface CmsSearchRepo {
  listCollectionEntries(collectionSlug: CollectionsUnion): Promise<CmsSearchEntry[]>;
  clearCollection(collectionSlug: CollectionsUnion): Promise<void>;
  replaceDocuments(input: { documents: CmsSearchDocument[] }): Promise<void>;
  removeEntry(entryId: string): Promise<void>;
  optimize(): Promise<void>;
  query(input: CmsSearchQuery & { navigationKey: string | null }): Promise<CmsSearchRow[]>;
}

/** Stable ascending ID pages; composition supplies primary data and callers own scan budgets. */
export interface CmsContentRepo {
  listEntries(input: { collection: "blog" | "docs"; afterId?: string; limit: number }): Promise<CmsContentEntry[]>;
  listNavigation(input: { afterId?: string; limit: number }): Promise<CmsContentNavigationItem[]>;
  listTagLabels(input: { afterId?: string; limit: number }): Promise<CmsContentTagLabel[]>;
}
