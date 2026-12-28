/** @aiPurpose Maintenance dependencies expressed as cache and CMS capabilities. */
import type { CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import type { CmsCachePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";
import type { EdgeHtmlZonePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/edge-html-cache.ts";

/** @aiPurpose Supply actual maintenance mechanisms without framework globals. @aiUsage Keep CMS atomic rebuilds in the CMS provider and KV deletion scoped to the requested page prefix. */
export interface AdminSystemDependencies {
  pageCache: { deleteByPrefix(input: { prefix: string }): Promise<number> };
  workersCache: {
    isAvailable(): boolean;
    purgeEverything(): Promise<{ success: boolean; errors: { message: string }[] }>;
  };
  zoneCache: {
    isConfigured(): Promise<boolean>;
    getConfig(): Promise<{ zoneId: string } | null>;
    purgeEverything(input: { zoneId: string }): Promise<{ purgeId: string | null }>;
  };
  publicPages: { listPathnames(): Promise<string[]> };
  edgeCache: {
    purgePages(input: { pathnames: string[]; subtreePathnames: string[] }): Promise<{ deletedCount: number; zonePurge: EdgeHtmlZonePurgeOutcome }>;
  };
  cms: {
    assertEnabled(): void;
    searchableCollections(): CollectionsUnion[];
    isSearchEnabled(collection: CollectionsUnion): boolean;
    rebuildSearchIndex(collection: CollectionsUnion): Promise<unknown>;
    invalidateSearch(collection: CollectionsUnion | undefined): Promise<CmsCachePurgeOutcome>;
    invalidateAll(): Promise<CmsCachePurgeOutcome>;
  };
}
