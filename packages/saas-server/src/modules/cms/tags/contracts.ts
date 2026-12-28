import type { CmsTagWithCount, CmsTaggedEntry, CmsTag, CmsTagLocaleSibling } from "@xsaas/saas-server/modules/cms/model/index.ts";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CreateCmsTagParams, UpdateCmsTagParams, DeleteCmsTagParams, CreateCmsTagTranslationParams, GetCmsTagsParams, GetCmsEntriesByTagIdParams } from "./types";
export interface CmsTagWriter {
  createCmsTag(params: CreateCmsTagParams): Promise<CmsTag>;
  updateCmsTag(params: UpdateCmsTagParams): Promise<CmsTag | undefined>;
  deleteCmsTag(id: DeleteCmsTagParams): Promise<CmsTag | undefined>;
  createCmsTagTranslation(params: CreateCmsTagTranslationParams): Promise<CmsTag & { aiTranslated: boolean }>;
}
export interface CmsTagReader {
  getCmsTags(params?: GetCmsTagsParams): Promise<CmsTagWithCount[]>;
  getFreshCmsTags(params?: GetCmsTagsParams): Promise<CmsTagWithCount[]>;
  getCmsTagById(id: string): Promise<CmsTag | undefined>;
  getCmsTagLocaleSiblings(slug: string): Promise<CmsTagLocaleSibling[]>;
  getCmsTagLocaleCoverage(): Promise<Map<string, Set<Locale>>>;
  getCmsEntriesByTagId(params: GetCmsEntriesByTagIdParams): Promise<Record<string, CmsTaggedEntry[]>>;
}
export interface CmsTagService extends CmsTagWriter, CmsTagReader {}
