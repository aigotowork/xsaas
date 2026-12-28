import "server-only";
import { desc, eq, inArray, sql } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { cmsMediaTable, cmsEntryTable, cmsEntryMediaTable } from "@xsaas/app/db/schema.ts";
import { getCmsMediaSearchCondition } from "./media-search";
import type { CmsMediaRepo } from "./contracts";
export function createCmsMediaRepo({ db }: { db(): ReturnType<typeof getDB> }): CmsMediaRepo {
  return {
    async listMedia({ page, limit }) {
      const [media, [{ count }]] = await Promise.all([
        db().select({ id: cmsMediaTable.id, fileName: cmsMediaTable.fileName, mimeType: cmsMediaTable.mimeType, sizeInBytes: cmsMediaTable.sizeInBytes, bucketKey: cmsMediaTable.bucketKey, width: cmsMediaTable.width, height: cmsMediaTable.height, alt: cmsMediaTable.alt, uploadedBy: cmsMediaTable.uploadedBy, createdAt: cmsMediaTable.createdAt, updatedAt: cmsMediaTable.updatedAt }).from(cmsMediaTable).orderBy(desc(cmsMediaTable.createdAt)).limit(limit).offset((page - 1) * limit),
        db().select({ count: sql<number>`count(*)` }).from(cmsMediaTable),
      ]);
      const usage = media.length === 0 ? [] : await db().select({ mediaId: cmsEntryMediaTable.mediaId, usageCount: sql<number>`count(distinct ${cmsEntryMediaTable.entryId})` }).from(cmsEntryMediaTable).where(inArray(cmsEntryMediaTable.mediaId, media.map((item) => item.id))).groupBy(cmsEntryMediaTable.mediaId);
      const counts = new Map(usage.map((row) => [row.mediaId, Number(row.usageCount)]));
      return { media: media.map((item) => ({ ...item, usageCount: counts.get(item.id) ?? 0 })), total: count };
    },
    listPicker: ({ page, limit, search }) => db().select({ id: cmsMediaTable.id, fileName: cmsMediaTable.fileName, mimeType: cmsMediaTable.mimeType, sizeInBytes: cmsMediaTable.sizeInBytes, bucketKey: cmsMediaTable.bucketKey, width: cmsMediaTable.width, height: cmsMediaTable.height, alt: cmsMediaTable.alt, createdAt: cmsMediaTable.createdAt }).from(cmsMediaTable).where(getCmsMediaSearchCondition({ search })).orderBy(desc(cmsMediaTable.createdAt)).limit(limit).offset((page - 1) * limit),
    async findMedia({ mediaId }) { const [media] = await db().select().from(cmsMediaTable).where(eq(cmsMediaTable.id, mediaId)); return media; },
    relatedEntries: ({ mediaId }) => db().select({ id: cmsEntryTable.id, title: cmsEntryTable.title, slug: cmsEntryTable.slug, collection: cmsEntryTable.collection, status: cmsEntryTable.status, createdAt: cmsEntryTable.createdAt }).from(cmsEntryMediaTable).innerJoin(cmsEntryTable, eq(cmsEntryMediaTable.entryId, cmsEntryTable.id)).where(eq(cmsEntryMediaTable.mediaId, mediaId)).orderBy(desc(cmsEntryTable.createdAt)),
    contentEntries: ({ mediaId }) => db().select({ id: cmsEntryTable.id, slug: cmsEntryTable.slug, collection: cmsEntryTable.collection, title: cmsEntryTable.title, seoDescription: cmsEntryTable.seoDescription, content: cmsEntryTable.content }).from(cmsEntryMediaTable).innerJoin(cmsEntryTable, eq(cmsEntryMediaTable.entryId, cmsEntryTable.id)).where(eq(cmsEntryMediaTable.mediaId, mediaId)),
    async updateMedia({ mediaId, fields }) { const [media] = await db().update(cmsMediaTable).set(fields).where(eq(cmsMediaTable.id, mediaId)).returning(); return media; },
    async writeEntryContent({ id, content }) { await db().update(cmsEntryTable).set({ content }).where(eq(cmsEntryTable.id, id)); },
    byBucketKey: ({ bucketKey }) => db().select({ id: cmsMediaTable.id, fileName: cmsMediaTable.fileName, bucketKey: cmsMediaTable.bucketKey, alt: cmsMediaTable.alt, width: cmsMediaTable.width, height: cmsMediaTable.height }).from(cmsMediaTable).where(eq(cmsMediaTable.bucketKey, bucketKey)),
    async countUsage({ mediaId }) { const [row] = await db().select({ count: sql<number>`count(*)` }).from(cmsEntryMediaTable).where(eq(cmsEntryMediaTable.mediaId, mediaId)); return row.count; },
    async deleteMedia({ mediaId }) { await db().delete(cmsMediaTable).where(eq(cmsMediaTable.id, mediaId)); },
    async insertMedia(input) { const [media] = await db().insert(cmsMediaTable).values(input).returning(); return media; },
    async findMediaIds({ bucketKeys }) {
      if (bucketKeys.length === 0) {
        return [];
      }
      return (await db().select({ id: cmsMediaTable.id }).from(cmsMediaTable).where(inArray(cmsMediaTable.bucketKey, bucketKeys))).map((row) => row.id);
    },
    async clearRelationships({ entryId }) { await db().delete(cmsEntryMediaTable).where(eq(cmsEntryMediaTable.entryId, entryId)); },
    async addRelationships({ relationships }) { await db().insert(cmsEntryMediaTable).values(relationships); },
  };
}
