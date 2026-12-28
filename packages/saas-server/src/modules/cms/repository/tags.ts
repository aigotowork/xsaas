import "server-only";
import { eq } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { cmsTagTable } from "@xsaas/app/db/schema.ts";
import type { CmsTagRepo } from "./contracts";
export function createCmsTagRepo({ db }: { db(): ReturnType<typeof getDB> }): CmsTagRepo {
  return {
    findTag: (where) => db().query.cmsTagTable.findFirst({ where }),
    async insertTag(input) { const [tag] = await db().insert(cmsTagTable).values(input).returning(); return tag; },
    async updateTag({ id, fields }) { const [tag] = await db().update(cmsTagTable).set(fields).where(eq(cmsTagTable.id, id)).returning(); return tag; },
    async renameGroup({ fromSlug, toSlug }) { await db().update(cmsTagTable).set({ slug: toSlug }).where(eq(cmsTagTable.slug, fromSlug)); },
    async recolorGroup({ slug, color }) { await db().update(cmsTagTable).set({ color }).where(eq(cmsTagTable.slug, slug)); },
    async deleteTag({ id, slug }) {
      if (id !== undefined) {
        await db().delete(cmsTagTable).where(eq(cmsTagTable.id, id));
      } else if (slug !== undefined) {
        await db().delete(cmsTagTable).where(eq(cmsTagTable.slug, slug));
      }
    },
  };
}
