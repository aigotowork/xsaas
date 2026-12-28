import "server-only";
import { gt } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { buildCmsRelationsQuery, withFeaturedImageUrl } from "./read-helpers";
import type { CmsCollectionListItem } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsContentRepo } from "./contracts";
export function createCmsContentRepo({ db }: { db(): ReturnType<typeof getDB> }): CmsContentRepo {
  return {
    async listEntries({ collection, afterId, limit }) {
      const entries = await db().query.cmsEntryTable.findMany({ where: { collection, ...(afterId ? { RAW: (table) => gt(table.id, afterId) } : {}) }, columns: { content: false, fields: false }, orderBy: { id: "asc" }, limit, with: buildCmsRelationsQuery({ createdByUser: true, tags: true }) });
      return entries.map((row) => {
        const entry = withFeaturedImageUrl(row as CmsCollectionListItem);
        const { id, slug, locale, status, title, seoDescription, publishedAt, featuredImageUrl, featuredImage, createdByUser, tags } = entry;
        return { id, slug, locale, status, title, seoDescription, publishedAt, featuredImageUrl, featuredImage: featuredImage ? { alt: featuredImage.alt } : featuredImage, createdByUser: createdByUser ? { id: createdByUser.id, firstName: createdByUser.firstName, lastName: createdByUser.lastName, avatar: createdByUser.avatar } : undefined, tags: tags?.map(({ tag }) => ({ tag: { id: tag.id, slug: tag.slug, name: tag.name, description: tag.description } })) };
      });
    },
    listNavigation: ({ afterId, limit }) => db().query.cmsNavigationItemTable.findMany({ where: { navigationKey: "docs", ...(afterId ? { RAW: (table) => gt(table.id, afterId) } : {}) }, orderBy: { id: "asc" }, limit }),
    listTagLabels: ({ afterId, limit }) => db().query.cmsTagTable.findMany({ where: afterId ? { RAW: (table) => gt(table.id, afterId) } : undefined, columns: { id: true, slug: true, locale: true, name: true, description: true }, orderBy: { id: "asc" }, limit }),
  };
}
