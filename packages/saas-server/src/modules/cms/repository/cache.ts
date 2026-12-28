import "server-only";
import { and, count, eq, inArray } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { cmsEntryTable, cmsEntryTagTable, cmsTagTable, cmsNavigationItemTable, userTable } from "@xsaas/app/db/schema.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { BLOG_BASE_PATH, BLOG_COLLECTION_SLUG, getBlogTagPagePath, getBlogAuthorPagePath } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import type { CmsCacheRepo } from "./contracts";
import { chunk } from "@xsaas/saas-server/runtime/utils/async/chunk.ts";

// Leave room for the navigation key under D1's statement parameter limit.
const NAVIGATION_LOOKUP_CHUNK_SIZE = 90;

export function createCmsCacheRepo({ db }: { db(): ReturnType<typeof getDB> }): CmsCacheRepo {
  return {
    getAllCmsEntryRefs: () => db().select({ collection: cmsEntryTable.collection, slug: cmsEntryTable.slug, status: cmsEntryTable.status }).from(cmsEntryTable),
    getCmsTagGroupEntryRefs: ({ tagSlug }) => db().select({ collection: cmsEntryTable.collection, slug: cmsEntryTable.slug }).from(cmsEntryTagTable).innerJoin(cmsTagTable, and(eq(cmsTagTable.id, cmsEntryTagTable.tagId), eq(cmsTagTable.slug, tagSlug), eq(cmsTagTable.locale, DEFAULT_LOCALE))).innerJoin(cmsEntryTable, eq(cmsEntryTable.id, cmsEntryTagTable.entryId)),
    getCmsEntryRefsRenderingAuthor: ({ userId }) => db().selectDistinct({ collection: cmsEntryTable.collection, slug: cmsEntryTable.slug }).from(cmsEntryTable).where(and(eq(cmsEntryTable.createdBy, userId), eq(cmsEntryTable.status, CMS_ENTRY_STATUS.PUBLISHED))),
    async readNavigationPaths({ navigationKey, slugs }) {
      const paths: string[] = [];
      for (const slugChunk of chunk({ items: slugs, size: NAVIGATION_LOOKUP_CHUNK_SIZE })) {
        const rows = await db().select({ resolvedPath: cmsNavigationItemTable.resolvedPath }).from(cmsNavigationItemTable).innerJoin(cmsEntryTable, eq(cmsEntryTable.id, cmsNavigationItemTable.entryId)).where(and(eq(cmsNavigationItemTable.navigationKey, navigationKey), inArray(cmsEntryTable.slug, slugChunk)));
        paths.push(...rows.flatMap((row) => row.resolvedPath ? [row.resolvedPath] : []));
      }
      return paths;
    },
    async readNavigationPagePaths({ navigationKeys }) {
      const rows = await db().select({ resolvedPath: cmsNavigationItemTable.resolvedPath }).from(cmsNavigationItemTable).where(inArray(cmsNavigationItemTable.navigationKey, navigationKeys));
      return rows.flatMap((row) => row.resolvedPath ? [row.resolvedPath] : []);
    },
    async getBlogListingPostCounts() {
      try {
        const isPublishedBlogPost = and(eq(cmsEntryTable.collection, BLOG_COLLECTION_SLUG), eq(cmsEntryTable.status, CMS_ENTRY_STATUS.PUBLISHED));
        const [[blog], tags, authors] = await Promise.all([
          db().select({ postCount: count() }).from(cmsEntryTable).where(isPublishedBlogPost),
          db().select({ slug: cmsTagTable.slug, postCount: count() }).from(cmsEntryTagTable).innerJoin(cmsTagTable, eq(cmsTagTable.id, cmsEntryTagTable.tagId)).innerJoin(cmsEntryTable, eq(cmsEntryTable.id, cmsEntryTagTable.entryId)).where(isPublishedBlogPost).groupBy(cmsTagTable.slug),
          db().select({ id: userTable.id, firstName: userTable.firstName, lastName: userTable.lastName, postCount: count() }).from(cmsEntryTable).innerJoin(userTable, eq(userTable.id, cmsEntryTable.createdBy)).where(isPublishedBlogPost).groupBy(userTable.id),
        ]);
        return [{ pathname: BLOG_BASE_PATH, postCount: blog?.postCount ?? 0 }, ...tags.map(({ slug, postCount }) => ({ pathname: getBlogTagPagePath(slug), postCount })), ...authors.map(({ postCount, ...author }) => ({ pathname: getBlogAuthorPagePath(author), postCount }))];
      } catch (error) {
        console.error("Blog listing post count lookup failed", error);
        return [];
      }
    },
  };
}
