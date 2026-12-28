import type { CmsCacheRepo, CmsEntryRepo, CmsNavigationRepo, CmsTagRepo, CmsVersionRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import type { CmsEntryRef, CmsEntryStatusRef, AdminCmsEntryPage, CmsEntry, TranslatableEntryField, CmsAuthorFields } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { JSONContent } from "@tiptap/core";
import type { CollectionsUnion, CmsNavigationKey } from "@xsaas/app/config/cms-collections.ts";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";

import type { CmsCachePurgeOutcome, WorkersCachePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";
import type { EdgeHtmlZonePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/edge-html-cache.ts";
import type { CmsEntryChange, CmsInvalidationScope, HeaderItemChange, PublishStateChange } from "./cache/cms-invalidation-scopes";
import type { CmsEntryService, CmsEntryReader, CmsVersionHistory } from "./entry/contracts";

import type { CmsTagReader, CmsTagService } from "./tags/contracts";

import type { CmsNavigationReader, CmsNavigationService } from "./navigation/contracts";
import type { CmsMediaService } from "./media/contracts";
import type { CmsSearchService } from "./search/contracts";
import type { CmsIconService } from "./icons/contracts";

export interface CmsInvalidationTarget { entries: CmsEntryRef[]; entryChange: CmsEntryChange; knownPagePathnames: string[]; navigationKeys: CmsNavigationKey[]; scopes: CmsInvalidationScope[]; }
export interface CmsEntryInvalidation { entries: CmsEntryRef[]; warmEntries?: CmsEntryRef[]; knownPagePathnames?: string[]; publishStateChange?: PublishStateChange | null; purgeSiteHeader?: boolean; }
export interface CmsCacheService {
  getAllCmsEntryRefs(): Promise<CmsEntryStatusRef[]>;
  getCmsTagGroupEntryRefs(input: { tagSlug: string }): Promise<CmsEntryRef[]>;
  runCmsCacheInvalidation(input: { tags: readonly string[]; purgePages?: () => Promise<EdgeHtmlZonePurgeOutcome> }): Promise<CmsCachePurgeOutcome>;
  invalidateCmsTagGroupCaches(input: { entryRefs: CmsEntryRef[]; knownPagePathnames?: string[] }): Promise<CmsCachePurgeOutcome>;
  invalidateCmsNavigationCaches(input: { navigationKey: CmsNavigationKey; knownPagePathnames?: string[]; pageChange: HeaderItemChange }): Promise<CmsCachePurgeOutcome>;
  invalidateCmsEntries(input: CmsEntryInvalidation): Promise<CmsCachePurgeOutcome>;
  invalidateDeletedCmsEntry(input: { collectionSlug: CollectionsUnion; slug: string; pagePathnames: string[]; publishStateChange: PublishStateChange | null }): Promise<CmsCachePurgeOutcome>;
  repurgeCmsCaches(target: CmsInvalidationTarget): Promise<CmsCachePurgeOutcome>;
  invalidateAllCmsCaches(): Promise<CmsCachePurgeOutcome>;
  invalidateEntryAndCollection(input: { collectionSlug: CollectionsUnion; slug: string; alsoPurgeSlugs?: string[]; warm?: boolean; publishStateChange?: PublishStateChange | null; purgeSiteHeader?: boolean }): Promise<CmsCachePurgeOutcome>;
}
export interface CmsPathReader {
  getCmsNavigationEntryPaths(input: { entries: CmsEntryRef[] }): Promise<string[]>;
  getCmsNavigationPagePaths(input: { navigationKeys: CmsNavigationKey[] }): Promise<string[]>;
}
export interface CmsPagePurger {
  purgeCmsPages(input: { entries: CmsEntryRef[]; knownPagePathnames?: string[]; navigationKeys: CmsNavigationKey[]; readAllEntryRefs(): Promise<CmsEntryStatusRef[]>; scopes: CmsInvalidationScope[] }): Promise<EdgeHtmlZonePurgeOutcome>;
}
export interface CmsCacheDependencies {
  enabled: boolean;
  store: CmsCacheRepo;
  pages: CmsPagePurger;
  revalidateCacheTag(tag: string): Promise<void>;
  purgeWorkersCacheAfterWrite(input: { tags: string[] }): Promise<WorkersCachePurgeOutcome>;
  clearNavigationMemos(): void;
  readLiveBlogPostCount(): Promise<number>;
  readLiveDocsPageCount(): Promise<number>;
  warmCmsEntryPages(input: { entries: CmsEntryRef[] }): void;
  enqueueCmsRepurge(input: CmsInvalidationTarget & { delaySeconds: number }): Promise<unknown>;
}
export interface CmsAiText { generate(input: { prompt: string; maxTokens?: number }): Promise<string | null>; }
export interface CmsTranslateEntryInput { title: string; seoDescription: string | null; content: JSONContent; sourceLocale: Locale; targetLocale: Locale; only?: readonly TranslatableEntryField[]; }
export interface CmsTranslatedEntry { title: string; seoDescription: string | null; content: JSONContent; translated: boolean; }
export interface CmsTranslationService {
  translateEntryFields(input: CmsTranslateEntryInput): Promise<CmsTranslatedEntry>;
  translateText(input: { text: string; sourceLocale: Locale; targetLocale: Locale }): Promise<{ text: string; translated: boolean }>;
  translateTagFields(input: { name: string; description: string | null; sourceLocale: Locale; targetLocale: Locale }): Promise<{ name: string; description: string | null; translated: boolean }>;
  generateSeoDescription(input: { title: string; content: JSONContent; collectionSlug: CollectionsUnion; locale?: Locale }): Promise<string | null>;
}
export interface CmsPublishPlan { dedupeKey: string; payload: { entryId: string; planRevision: number; scheduledAt: string }; runAt: Date; }
export interface CmsPublishSchedule { schedule(input: CmsPublishPlan): Promise<unknown>; remove(input: { dedupeKey: string }): Promise<unknown>; }
export interface CmsPublishingService {
  deleteCmsPublishSchedule(entryId: string): Promise<void>;
  syncCmsPublishSchedule(entry: Pick<CmsEntry, "id" | "status" | "publishedAt" | "updateCounter">): Promise<void>;
  finalizePublishedEntry(input: { entry: CmsEntry; publishStateChange: PublishStateChange | null }): Promise<boolean>;
  publishCmsEntryNow(input: { entryId: string; now?: Date }): Promise<CmsEntry | null>;
}
export interface CmsScheduledPublisher { publishScheduledCmsEntryIfDue(input: { entryId: string; planRevision?: number; scheduledAt?: string; now?: Date }): Promise<CmsEntry | null>; }
export interface CmsMediaTracker { syncEntryMediaRelationships(input: { entryId: string; content: unknown; featuredImageId?: string | null }): Promise<void>; }
export interface CmsGroupService { assertCmsSlugAvailable(input: { collection: CollectionsUnion; slug: string }): Promise<void>; syncCmsGroupSearch(input: { collection: CollectionsUnion; slug: string }): Promise<CmsEntry[]>; }
export interface CmsGroupDependencies { store: CmsEntryRepo; search: Pick<CmsSearchService, "syncCmsEntrySearch">; }
export interface CmsEntryMutationDependencies {
  store: CmsEntryRepo; now(): Date; assertCmsEnabled(): void; cache: Pick<CmsCacheService, "invalidateDeletedCmsEntry" | "invalidateEntryAndCollection">;
  paths: Pick<CmsPathReader, "getCmsNavigationEntryPaths">; search: Pick<CmsSearchService, "removeCmsEntrySearch" | "syncCmsEntrySearch">;
  publishing: Pick<CmsPublishingService, "deleteCmsPublishSchedule" | "syncCmsPublishSchedule">; groups: CmsGroupService; history: CmsVersionHistory;
  media: CmsMediaTracker; translation: Pick<CmsTranslationService, "translateEntryFields" | "generateSeoDescription">;
}
export interface CmsVersionDependencies {
  store: CmsVersionRepo; entries: CmsEntryRepo; assertCmsEnabled(): void;
  cache: Pick<CmsCacheService, "invalidateEntryAndCollection">; search: Pick<CmsSearchService, "syncCmsEntrySearch">;
  publishing: Pick<CmsPublishingService, "syncCmsPublishSchedule">; groups: CmsGroupService; history: CmsVersionHistory; media: CmsMediaTracker; now(): Date;
}
export interface CmsPublishingDependencies {
  store: CmsEntryRepo; assertCmsEnabled(): void; schedule: CmsPublishSchedule; cache: Pick<CmsCacheService, "invalidateEntryAndCollection">;
  search: Pick<CmsSearchService, "syncCmsEntrySearch">; history: CmsVersionHistory; now(): Date;
}
export interface CmsScheduledDependencies { enabled: boolean; store: CmsEntryRepo; publishing: Pick<CmsPublishingService, "finalizePublishedEntry">; now(): Date; }
export interface CmsTagDependencies { store: CmsTagRepo; assertCmsEnabled(): void; cache: Pick<CmsCacheService, "getCmsTagGroupEntryRefs" | "invalidateCmsTagGroupCaches">; translation: Pick<CmsTranslationService, "translateTagFields">; }
export interface CmsAuthorService {
  invalidateCmsAuthorAfterUserWrite(input: { userId: string; before: CmsAuthorFields; after: CmsAuthorFields }): Promise<void>;
  getCmsEntryRefsRenderingAuthor(input: { userId: string }): Promise<CmsEntryRef[]>;
}
export interface CmsService {
  entries: CmsEntryService; tags: CmsTagService; navigation: CmsNavigationService; media: CmsMediaService;
  search: CmsSearchService; publishing: CmsPublishingService & CmsScheduledPublisher; cache: CmsCacheService; authors: CmsAuthorService; translation: CmsTranslationService; icons: CmsIconService;
}
export interface CmsDependencies {
  enabled: boolean; now(): Date; assertCmsEnabled(): void;
  entryStore: CmsEntryRepo; versionStore: CmsVersionRepo; tagStore: CmsTagRepo; navigationStore: CmsNavigationRepo;
  entryReads: CmsEntryReader; tagReads: CmsTagReader; navigationReads: CmsNavigationReader;
  cache: CmsCacheService; paths: CmsPathReader; search: CmsSearchService; translation: CmsTranslationService; icons: CmsIconService;
  schedule: CmsPublishSchedule; media: CmsMediaService & CmsMediaTracker; authors: CmsAuthorService; revalidatePath(path: string): void; randomId(): string;
}

export interface CmsAdministration {
  listAdminCmsEntries(input: { collectionSlug: CollectionsUnion; page: number; pageSize: number }): Promise<AdminCmsEntryPage>;
  publishCmsEntryNow(input: { entryId: string; now?: Date }): Promise<CmsEntry | null>;
}
