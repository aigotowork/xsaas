import { clearNavigationMemos } from "@xsaas/saas-server/modules/cms/navigation/navigation-memos.ts";
import { createCmsCacheService } from "@xsaas/saas-server/modules/cms/cache/cms-cache-invalidation.ts";
import { createCmsCacheRepo, createCmsEntryRepo, createCmsVersionRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { createCmsVersionHistory } from "@xsaas/saas-server/modules/cms/entry/version-history.ts";
import { createCmsPublishingService } from "@xsaas/saas-server/modules/cms/entry/publishing.ts";
import type { CmsCacheDependencies, CmsCacheService } from "@xsaas/saas-server/modules/cms/contracts.ts";
import type { CmsSearchService } from "@xsaas/saas-server/modules/cms/search/contracts.ts";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";

export function createTestCache(input: Partial<CmsCacheDependencies> & { db?: () => ReturnType<typeof getDB> } = {}): CmsCacheService {
  const { db, ...dependencies } = input;
  return createCmsCacheService({
    enabled: true,
    store: db ? createCmsCacheRepo({ db }) : { getAllCmsEntryRefs: async () => [], getCmsTagGroupEntryRefs: async () => [], getCmsEntryRefsRenderingAuthor: async () => [], readNavigationPaths: async () => [], readNavigationPagePaths: async () => [], getBlogListingPostCounts: async () => [] },
    clearNavigationMemos, pages: { purgeCmsPages: async () => "none" }, revalidateCacheTag: async () => {}, purgeWorkersCacheAfterWrite: async () => "ok", readLiveBlogPostCount: async () => 100, readLiveDocsPageCount: async () => 100, warmCmsEntryPages: () => {}, enqueueCmsRepurge: async () => {}, ...dependencies,
  });
}
export function createTestPublishing({ db, cache, syncSearch, schedule, remove }: {
  db(): ReturnType<typeof getDB>; cache: Pick<CmsCacheService, "invalidateEntryAndCollection">;
  syncSearch: CmsSearchService["syncCmsEntrySearch"]; schedule: (input: unknown) => Promise<unknown>; remove: (input: unknown) => Promise<unknown>;
}) {
  return createCmsPublishingService({ store: createCmsEntryRepo({ db }), assertCmsEnabled: () => {}, schedule: { schedule, remove }, cache, search: { syncCmsEntrySearch: syncSearch }, history: createCmsVersionHistory({ store: createCmsVersionRepo({ db }) }), now: () => new Date() });
}
