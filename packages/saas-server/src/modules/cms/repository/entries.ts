import "server-only";
import { and, count, desc, eq, inArray, lt } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { cmsEntryTable, cmsEntryTagTable, cmsEntryVersionTable } from "@xsaas/app/db/schema.ts";
import { CMS_AUTHOR_COLUMNS, CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsEntryRepo, CmsVersionRepo } from "./contracts";

export function createCmsEntryRepo({ db }: { db(): ReturnType<typeof getDB> }): CmsEntryRepo {
  return {
    findEntry: (where) => db().query.cmsEntryTable.findFirst({ where }),
    listGroup: (where) => db().query.cmsEntryTable.findMany({ where }),
    async insertEntry(entry) {
      const [created] = await db().insert(cmsEntryTable).values(entry).returning();
      return created;
    },
    async updateEntry({ id, patch, renameGroup }) {
      const statement = db().update(cmsEntryTable).set(patch).where(eq(cmsEntryTable.id, id)).returning();
      const [[entry]] = renameGroup ? await db().batch([
        statement,
        db().update(cmsEntryTable).set({ slug: renameGroup.toSlug }).where(and(eq(cmsEntryTable.collection, renameGroup.collection), eq(cmsEntryTable.slug, renameGroup.fromSlug))),
      ]) : [await statement];
      return entry ?? null;
    },
    async deleteEntries({ ids }) { await db().delete(cmsEntryTable).where(inArray(cmsEntryTable.id, ids)); },
    async addEntryTags({ entryId, tagIds }) {
      if (tagIds.length > 0) {
        await db().insert(cmsEntryTagTable).values(tagIds.map((tagId) => ({ entryId, tagId })));
      }
    },
    async replaceEntryTags({ entryId, tagIds }) {
      await db().batch([
        db().delete(cmsEntryTagTable).where(eq(cmsEntryTagTable.entryId, entryId)),
        ...(tagIds.length > 0 ? [db().insert(cmsEntryTagTable).values(tagIds.map((tagId) => ({ entryId, tagId })))] : []),
      ]);
    },
    async readEntryTags({ entryId }) {
      return (await db().query.cmsEntryTagTable.findMany({ where: { entryId } })).map((row) => row.tagId);
    },
    async publishCompareAndSet({ entry, publishedAt, matchPublishedAt }) {
      const [updated] = await db().update(cmsEntryTable).set({ status: CMS_ENTRY_STATUS.PUBLISHED, ...(publishedAt ? { publishedAt } : {}) }).where(and(
        eq(cmsEntryTable.id, entry.id), eq(cmsEntryTable.status, entry.status), eq(cmsEntryTable.updateCounter, entry.updateCounter ?? 0),
        ...(matchPublishedAt && entry.publishedAt ? [eq(cmsEntryTable.publishedAt, entry.publishedAt)] : []),
      )).returning();
      return updated ?? null;
    },
  };
}

export function createCmsVersionRepo({ db }: { db(): ReturnType<typeof getDB> }): CmsVersionRepo {
  return {
    listVersions: (entryId) => db().query.cmsEntryVersionTable.findMany({ where: { entryId }, orderBy: { versionNumber: "desc" }, with: { createdByUser: { columns: CMS_AUTHOR_COLUMNS } } }),
    async countVersions(entryId) { const [row] = await db().select({ count: count() }).from(cmsEntryVersionTable).where(eq(cmsEntryVersionTable.entryId, entryId)); return row?.count ?? 0; },
    findVersion: ({ entryId, versionId }) => db().query.cmsEntryVersionTable.findFirst({ where: { id: versionId, entryId } }),
    latestVersion: (entryId) => db().query.cmsEntryVersionTable.findFirst({ where: { entryId }, orderBy: { versionNumber: "desc" } }),
    async deleteVersion({ entryId, versionId }) { await db().delete(cmsEntryVersionTable).where(and(eq(cmsEntryVersionTable.id, versionId), eq(cmsEntryVersionTable.entryId, entryId))); },
    async restartVersionNumber(entryId) { await db().update(cmsEntryVersionTable).set({ versionNumber: 1 }).where(eq(cmsEntryVersionTable.entryId, entryId)); },
    async appendVersions({ rows }) { await db().insert(cmsEntryVersionTable).values(rows); },
    async versionFloor({ entryId, limit }) { return (await db().select({ versionNumber: cmsEntryVersionTable.versionNumber }).from(cmsEntryVersionTable).where(eq(cmsEntryVersionTable.entryId, entryId)).orderBy(desc(cmsEntryVersionTable.versionNumber)).limit(limit)).map((row) => row.versionNumber); },
    async pruneBelow({ entryId, floor }) { await db().delete(cmsEntryVersionTable).where(and(eq(cmsEntryVersionTable.entryId, entryId), lt(cmsEntryVersionTable.versionNumber, floor))); },
  };
}
