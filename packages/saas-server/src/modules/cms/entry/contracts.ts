import type { CmsCollectionListItem, CmsEntry, CmsEntryVersionListItem, CmsEntryVersionSnapshot, GetCmsCollectionResult } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";

import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { deleteCmsEntryVersionParamsSchema, revertCmsEntryToVersionParamsSchema } from "./schemas";
import type { CmsEntryLocaleSibling, GetCmsCollectionParams, GetCmsCollectionCountParams, GetCmsEntryByIdParams, GetCmsEntryBySlugParams, GetEntryLocalesParams, GetEntryLocalesForSlugsParams, CreateCmsEntryParams, UpdateCmsEntryParams, DeleteCmsEntryParams, CreateCmsEntryTranslationParams } from "./types";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

/** Trusted server capability. Entrypoints authorize admin writes before calling; public reads default to published rows. */
export interface CmsEntryReader {
  getCmsCollection<T extends CollectionsUnion>(params: GetCmsCollectionParams<T>): Promise<CmsCollectionListItem[]>;
  getFreshCmsCollection<T extends CollectionsUnion>(params: GetCmsCollectionParams<T>): Promise<CmsCollectionListItem[]>;
  getCmsCollectionCount<T extends CollectionsUnion>(params: GetCmsCollectionCountParams<T>): Promise<number>;
  getFreshCmsCollectionCount<T extends CollectionsUnion>(params: GetCmsCollectionCountParams<T>): Promise<number>;
  getCmsEntryById(params: GetCmsEntryByIdParams): Promise<GetCmsCollectionResult | null>;
  getCmsEntryBySlug<T extends CollectionsUnion>(params: GetCmsEntryBySlugParams<T>): Promise<GetCmsCollectionResult | null>;
  getEntryLocales(params: GetEntryLocalesParams): Promise<string[]>;
  getEntryLocaleSiblings(params: GetEntryLocalesParams): Promise<CmsEntryLocaleSibling[]>;
  getEntryLocalesForSlugs(params: GetEntryLocalesForSlugsParams): Promise<Map<string, Set<Locale>>>;
}

/** A committed entry is returned even if a reported post-commit effect fails. Canonical deletion removes the translation group. */
export interface CmsEntryWriter {
  createCmsEntry<T extends CollectionsUnion>(params: CreateCmsEntryParams<T>): Promise<CmsEntry>;
  updateCmsEntry(params: UpdateCmsEntryParams): Promise<CmsEntry | null>;
  deleteCmsEntry(params: DeleteCmsEntryParams): Promise<CmsEntry>;
  createCmsEntryTranslation(params: CreateCmsEntryTranslationParams): Promise<CmsEntry & { aiTranslated: boolean }>;
  retranslateCmsEntry(params: { id: string }): Promise<CmsEntry | null>;
  markCmsEntryTranslationReviewed(params: { id: string }): Promise<CmsEntry | null>;
}

export interface RevertedCmsEntry extends CmsEntry { scheduleCleared: boolean; }
export interface CmsVersionService {
  getCmsEntryVersions(entryId: string): Promise<CmsEntryVersionListItem[]>;
  getCmsEntryVersionCount(entryId: string): Promise<number>;
  deleteCmsEntryVersion(params: z.output<typeof deleteCmsEntryVersionParamsSchema>): Promise<void>;
  revertCmsEntryToVersion(params: z.output<typeof revertCmsEntryToVersionParamsSchema>): Promise<RevertedCmsEntry>;
}
export interface CmsEntryService extends CmsEntryReader, CmsEntryWriter, CmsVersionService {}
export interface CmsVersionRecord { existingEntry: CmsEntry; snapshot: CmsEntryVersionSnapshot; createdBy?: string; }
export interface CmsVersionHistory {
  recordCmsEntryVersion(params: CmsVersionRecord): Promise<void>;
  pruneCmsEntryVersions(entryId: string): Promise<void>;
}
