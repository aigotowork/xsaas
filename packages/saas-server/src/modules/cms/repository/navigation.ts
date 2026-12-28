import "server-only";
import { eq, inArray } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { cmsNavigationItemTable, cmsNavigationRedirectTable } from "@xsaas/app/db/schema.ts";
import type { CmsNavigationRepo } from "./contracts";
export function createCmsNavigationRepo({ db }: { db(): ReturnType<typeof getDB> }): CmsNavigationRepo {
  return {
    async readRedirect({ navigationKey, path }) { return (await db().query.cmsNavigationRedirectTable.findFirst({ where: { navigationKey, fromPath: path } })) ?? null; },
    readItems: ({ navigationKey }) => db().query.cmsNavigationItemTable.findMany({ where: { navigationKey }, orderBy: { sortOrder: "asc", createdAt: "asc" } }),
    readLinkedEntries: ({ ids, collection }) => db().query.cmsEntryTable.findMany({ where: { id: { in: ids }, collection } }),
    async saveItem({ id, exists, values }) {
      if (exists) {
        await db().update(cmsNavigationItemTable).set(values).where(eq(cmsNavigationItemTable.id, id));
      } else {
        await db().insert(cmsNavigationItemTable).values({ id, ...values });
      }
    },
    async removeItems({ ids }) { await db().delete(cmsNavigationItemTable).where(inArray(cmsNavigationItemTable.id, ids)); },
    async saveRedirect({ navigationKey, fromPath, toPath, now }) { await db().insert(cmsNavigationRedirectTable).values({ navigationKey, fromPath, toPath, statusCode: 307 }).onConflictDoUpdate({ target: [cmsNavigationRedirectTable.navigationKey, cmsNavigationRedirectTable.fromPath], set: { toPath, statusCode: 307, updatedAt: now } }); },
  };
}
