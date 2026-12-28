import type { CmsSearchDocument, CmsSearchRow } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { CmsSearchRepo } from "./contracts";
const INSERT_CMS_ENTRY_SEARCH_SQL = "INSERT INTO cms_entry_search(entryId, collection, slug, title, seoDescription, body) VALUES (?, ?, ?, ?, ?, ?)";
export function createCmsSearchRepo({ db, d1 }: { db(): ReturnType<typeof getDB>; d1: Pick<D1Database, "prepare" | "batch"> }): CmsSearchRepo {
  function prepareDocument(document: CmsSearchDocument) { return d1.prepare(INSERT_CMS_ENTRY_SEARCH_SQL).bind(document.entryId, document.collection, document.slug, document.title, document.seoDescription ?? "", document.body); }
  return {
    async listCollectionEntries(collectionSlug) { return (await db().query.cmsEntryTable.findMany({ where: { collection: collectionSlug }, columns: { id: true, collection: true, slug: true, title: true, seoDescription: true, content: true } })).map(({ id, ...entry }) => ({ ...entry, entryId: id })); },
    async clearCollection(collectionSlug) { await d1.prepare("DELETE FROM cms_entry_search WHERE collection = ?").bind(collectionSlug).run(); },
    async replaceDocuments({ documents }) {
      const placeholders = documents.map(() => "?").join(", ");
      await d1.batch([d1.prepare(`DELETE FROM cms_entry_search WHERE entryId IN (${placeholders})`).bind(...documents.map((entry) => entry.entryId)), ...documents.map(prepareDocument)]);
    },
    async removeEntry(entryId) { await d1.prepare("DELETE FROM cms_entry_search WHERE entryId = ?").bind(entryId).run(); },
    async optimize() { await d1.prepare("INSERT INTO cms_entry_search(cms_entry_search) VALUES('optimize')").run(); },
    async query({ collectionSlug, matchQuery, limit, locale, navigationKey }) {
      const result = await d1
        .prepare(
          `SELECT
            search.entryId as entryId,
            entry.title as title,
            entry.slug as slug,
            entry.seoDescription as seoDescription,
            navigation.resolvedPath as resolvedPath,
            snippet(cms_entry_search, 5, '', '', ' ... ', 18) as snippet
          FROM cms_entry_search AS search
          INNER JOIN cms_entry AS entry
            ON entry.id = search.entryId
          LEFT JOIN cms_entry AS anchor
            ON anchor.collection = entry.collection
            AND anchor.slug = entry.slug
            AND anchor.locale = ?
          LEFT JOIN cms_navigation_item AS navigation
            ON navigation.entryId = anchor.id
            AND navigation.navigationKey = ?
          WHERE cms_entry_search MATCH ?
            AND entry.collection = ?
            AND entry.locale = ?
            AND entry.status = ?
          -- Columns: entryId, collection, slug, title, seoDescription, body. The slug scores as a
          -- heading, the same weight the route half gives it in its heading tokens.
          ORDER BY bm25(cms_entry_search, 0.0, 0.0, 3.0, 8.0, 3.0, 1.5)
          LIMIT ?`
        )
        .bind(
          DEFAULT_LOCALE,
          navigationKey,
          matchQuery,
          collectionSlug,
          locale,
          CMS_ENTRY_STATUS.PUBLISHED,
          limit
        )
        .all<CmsSearchRow>();

      return result.results ?? [];
    },
  };
}
