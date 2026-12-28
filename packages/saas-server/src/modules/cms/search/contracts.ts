import type { CmsSearchEntry, CmsSearchResult } from "@xsaas/saas-server/modules/cms/model/index.ts";

import type { CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
export interface CmsSearchService {
  rebuildCmsSearchIndex(collectionSlug: CollectionsUnion): Promise<void>;
  syncCmsEntrySearch(input: CmsSearchEntry): Promise<void>;
  removeCmsEntrySearch(input: { entryId: string }): Promise<void>;
  searchCmsDocs(input: { query: string; limit?: number; locale: Locale }): Promise<CmsSearchResult[]>;
}
