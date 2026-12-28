import type { CmsSearchEntry, CmsSearchQuery, CmsSearchRow } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";
import type { CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { DOCS_SLUG } from "../navigation/docs-config";
import { normalizeSearchBody, buildCmsSearchMatchQuery, getCmsSearchCollectionConfig, isCollectionSearchEnabled } from "./selectors";
import type { CmsSearchService } from "./contracts";
import type { CmsSearchRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
export const CMS_SEARCH_REBUILD_CHUNK_SIZE = 50;
const DEFAULT_CMS_SEARCH_LIMIT = 8;
export function createCmsSearchService({ store, readResults }: { store: CmsSearchRepo; readResults(input: CmsSearchQuery): Promise<CmsSearchRow[]> }): CmsSearchService {
  function document(entry: CmsSearchEntry) { const { content, ...fields } = entry; return { ...fields, body: normalizeSearchBody(content) }; }
  return {
    async rebuildCmsSearchIndex(collectionSlug: CollectionsUnion) {
      const entries = await store.listCollectionEntries(collectionSlug);
      await store.clearCollection(collectionSlug);
      // Replace a bounded chunk atomically, so retries and overlapping rebuilds cannot duplicate FTS rows.
      for (let start = 0; start < entries.length; start += CMS_SEARCH_REBUILD_CHUNK_SIZE) {
        await store.replaceDocuments({ documents: entries.slice(start, start + CMS_SEARCH_REBUILD_CHUNK_SIZE).map(document) });
      }
      await store.optimize();
    },
    async syncCmsEntrySearch(entry) {
      if (!isCollectionSearchEnabled(entry.collection)) {
        await store.removeEntry(entry.entryId); await store.optimize(); return;
      }
      await store.replaceDocuments({ documents: [document(entry)] });
    },
    async removeCmsEntrySearch({ entryId }) { await store.removeEntry(entryId); await store.optimize(); },
    async searchCmsDocs({ query, limit = DEFAULT_CMS_SEARCH_LIMIT, locale }) {
      if (!isCollectionSearchEnabled(DOCS_SLUG)) {
        return [];
      }
      const matchQuery = buildCmsSearchMatchQuery(query);
      if (!matchQuery) {
        return [];
      }
      const config = getCmsSearchCollectionConfig(DOCS_SLUG);
      const rows = await readResults({ collectionSlug: DOCS_SLUG, matchQuery, limit, locale, query: query.trim().toLowerCase().replace(/\s+/g, " ") });
      return rows.map((row) => ({ ...row, resolvedPath: row.resolvedPath ?? config.fallbackBasePath ?? `/${DOCS_SLUG}/${row.slug}`, snippet: row.snippet?.trim() || row.seoDescription || row.title }));
    },
  };
}
