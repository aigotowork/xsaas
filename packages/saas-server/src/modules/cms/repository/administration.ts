import "server-only";
import { eq, sql } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { cmsEntryTable } from "@xsaas/app/db/schema.ts";
import type { CmsAdminRepo } from "./contracts";
export function createCmsAdminRepo({ db }: { db(): ReturnType<typeof getDB> }): CmsAdminRepo {
  return {
    async readEntryPage({ collectionSlug, page, pageSize }) {
      const [[{ count }], entries] = await Promise.all([
        db()
          .select({ count: sql<number>`count(*)` })
          .from(cmsEntryTable)
          .where(eq(cmsEntryTable.collection, collectionSlug)),
        db().query.cmsEntryTable.findMany({
          columns: {
            id: true,
            collection: true,
            slug: true,
            title: true,
            status: true,
            locale: true,
            publishedAt: true,
            updatedAt: true,
          },
          where: { collection: collectionSlug },
          orderBy: { createdAt: "desc" },
          limit: pageSize,
          offset: (page - 1) * pageSize,
        }),
      ]);

      return { entries, totalCount: count };
    },
  };
}
