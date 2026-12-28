import "server-only";
import { and, count, desc, eq } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { cmsEntryTable, cmsEntryTagTable, cmsTagTable } from "@xsaas/app/db/schema.ts";
import { CMS_ENTRY_STATUS, CMS_STATUS_FILTER_ALL } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { BLOG_COLLECTION_SLUG } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import type { CmsTagReadRepo } from "./contracts";
export function createCmsTagReadRepo({ db }: { db(): ReturnType<typeof getDB> }): CmsTagReadRepo {
  return {
    async listCanonicalTags({ locale, countPublishedPosts }) {
      return db()
        .select({
          id: cmsTagTable.id,
          name: cmsTagTable.name,
          slug: cmsTagTable.slug,
          description: cmsTagTable.description,
          color: cmsTagTable.color,
          // Always the canonical anchor's locale (DEFAULT_LOCALE); localized views
          // overlay only name/description, so id/slug/locale stay canonical.
          locale: cmsTagTable.locale,
          createdBy: cmsTagTable.createdBy,
          createdAt: cmsTagTable.createdAt,
          updatedAt: cmsTagTable.updatedAt,
          updateCounter: cmsTagTable.updateCounter,
          entryCount: countPublishedPosts ? count(cmsEntryTable.id) : count(cmsEntryTagTable.id),
        })
        .from(cmsTagTable)
        .leftJoin(cmsEntryTagTable, eq(cmsTagTable.id, cmsEntryTagTable.tagId))
        // The public tag pages list only published blog posts in their locale, so the count matches them.
        .leftJoin(cmsEntryTable, and(
          eq(cmsEntryTable.id, cmsEntryTagTable.entryId),
          eq(cmsEntryTable.status, CMS_ENTRY_STATUS.PUBLISHED),
          eq(cmsEntryTable.collection, BLOG_COLLECTION_SLUG),
          eq(cmsEntryTable.locale, locale),
        ))
        .where(eq(cmsTagTable.locale, DEFAULT_LOCALE))
        .groupBy(cmsTagTable.id)
        .orderBy(desc(cmsTagTable.createdAt));
    },
    async listLabels({ locale }) {
      return db()
        .select({
          slug: cmsTagTable.slug,
          name: cmsTagTable.name,
          description: cmsTagTable.description,
        })
        .from(cmsTagTable)
        .where(eq(cmsTagTable.locale, locale));
    },
    findById: (id) => db().query.cmsTagTable.findFirst({ where: { id } }),
    listLocaleSiblings: (slug) => db().select({ id: cmsTagTable.id, locale: cmsTagTable.locale, name: cmsTagTable.name }).from(cmsTagTable).where(eq(cmsTagTable.slug, slug)),
    listLocaleCoverage: () => db().selectDistinct({ slug: cmsTagTable.slug, locale: cmsTagTable.locale }).from(cmsTagTable),
    async listTaggedEntries({ tagId, status }) {
      const conditions = [eq(cmsEntryTagTable.tagId, tagId)];

      if (status !== CMS_STATUS_FILTER_ALL) {
        conditions.push(eq(cmsEntryTable.status, status));
      }

      return db()
        .select({
          id: cmsEntryTable.id,
          title: cmsEntryTable.title,
          slug: cmsEntryTable.slug,
          collection: cmsEntryTable.collection,
          status: cmsEntryTable.status,
          createdAt: cmsEntryTable.createdAt,
          updatedAt: cmsEntryTable.updatedAt,
        })
        .from(cmsEntryTagTable)
        .innerJoin(cmsEntryTable, eq(cmsEntryTagTable.entryId, cmsEntryTable.id))
        .where(and(...conditions))
        .orderBy(desc(cmsEntryTable.updatedAt));
    },
  };
}
