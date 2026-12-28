import "server-only";
import { and, count, eq, inArray } from "drizzle-orm";
import { cmsConfig, type CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { cmsEntryTable } from "@xsaas/app/db/schema.ts";
import { CMS_ENTRY_STATUS, CMS_STATUS_FILTER_ALL, type CmsStatusFilter } from "@xsaas/saas-server/modules/cms/model/index.ts";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CmsCollectionListItem, CmsIncludeRelations, GetCmsCollectionResult } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsEntryReadRepo } from "./contracts";
import { buildCmsRelationsQuery, buildStatusSqlCondition, buildStatusWhereCondition, withFeaturedImageUrl } from "./read-helpers";
type CmsQueryClient = ReturnType<typeof getDB>;

// The required supplier makes the caller choose primary versus replica without opening a default session.
export function createCmsEntryReadRepo({ db }: { db(): CmsQueryClient }): CmsEntryReadRepo {
  return {
    readCollection: (input) => queryCmsCollection({ ...input, db: db() }),
    countCollection: (input) => queryCmsCollectionCount({ ...input, db: db() }),
    async findById({ id, includeRelations }) {
      const entry = await db().query.cmsEntryTable.findFirst({ where: { id }, with: buildCmsRelationsQuery(includeRelations) });
      return entry ? withFeaturedImageUrl(entry as GetCmsCollectionResult) : null;
    },
    async findBySlug({ collectionSlug, slug, status, includeRelations, locale }) {
      const collection = resolveCollectionOrThrow(collectionSlug);
      const entry = await db().query.cmsEntryTable.findFirst({ where: { collection: collection.slug as CollectionsUnion, slug, locale, ...buildStatusWhereCondition(status) }, with: buildCmsRelationsQuery(includeRelations) });
      return entry ? withFeaturedImageUrl(entry as GetCmsCollectionResult) : null;
    },
    async listPublishedLocales({ collectionSlug, slug }) {
      const rows = await db()
        .selectDistinct({ locale: cmsEntryTable.locale })
        .from(cmsEntryTable)
        .where(buildEntryGroupWhere({ collectionSlug, slugs: [slug], status: CMS_ENTRY_STATUS.PUBLISHED }))
        .execute();
      return rows.map((row) => row.locale);
    },
    async listLocaleSnapshots({ collectionSlug, slug }) {
      return db()
        .select({
          id: cmsEntryTable.id,
          locale: cmsEntryTable.locale,
          status: cmsEntryTable.status,
          title: cmsEntryTable.title,
          seoDescription: cmsEntryTable.seoDescription,
          content: cmsEntryTable.content,
          sourceContentHashes: cmsEntryTable.sourceContentHashes,
        })
        .from(cmsEntryTable)
        .where(buildEntryGroupWhere({ collectionSlug, slugs: [slug], status: CMS_STATUS_FILTER_ALL }))
        .execute();
    },
    async listLocaleCoverage({ collectionSlug, slugs, status }) {
      return db()
        .selectDistinct({ slug: cmsEntryTable.slug, locale: cmsEntryTable.locale })
        .from(cmsEntryTable)
        .where(buildEntryGroupWhere({ collectionSlug, slugs, status }))
        .execute();
    },
  };
}

function resolveCollectionOrThrow(collectionSlug: string) {
  const collection = cmsConfig.collections[collectionSlug as CollectionsUnion];
  if (!collection) {
    throw new Error(`Collection "${String(collectionSlug)}" not found in CMS config`);
  }

  return collection;
}

// All locale-group readers share the collection guard and collection/slug/status predicates.
// Concrete projections keep Drizzle's executable query type instead of an unresolved generic selection.
function buildEntryGroupWhere({
  collectionSlug,
  slugs,
  status,
}: {
  collectionSlug: string;
  slugs: string[];
  // Required: a public read must name PUBLISHED, so a draft translation never becomes an hreflang.
  status: CmsStatusFilter;
}) {
  const collection = resolveCollectionOrThrow(collectionSlug);
  // Single slug uses `=` rather than `IN (…)` so the common one-entry lookup hits
  // a plain equality condition; `inArray` only when a batch of slugs is passed.
  const slugCondition = slugs.length === 1
    ? eq(cmsEntryTable.slug, slugs[0])
    : inArray(cmsEntryTable.slug, slugs);
  return and(
    eq(cmsEntryTable.collection, collection.slug as CollectionsUnion),
    slugCondition,
    buildStatusSqlCondition(status),
  );
}

async function queryCmsCollection({
  collectionSlug,
  status,
  includeRelations,
  locale,
  allLocales,
  limit,
  offset,
  db,
}: {
  collectionSlug: string;
  status: CmsStatusFilter;
  includeRelations?: CmsIncludeRelations;
  locale: Locale;
  allLocales: boolean;
  limit?: number;
  offset?: number;
  db: CmsQueryClient;
}): Promise<CmsCollectionListItem[]> {

  const collection = cmsConfig.collections[collectionSlug as CollectionsUnion];
  if (!collection) {
    throw new Error(`Collection "${String(collectionSlug)}" not found in CMS config`);
  }

  const statusCondition = buildStatusWhereCondition(status);

  const entries = await db.query.cmsEntryTable.findMany({
    where: {
      collection: collection.slug as CollectionsUnion,
      // Admin listing opts into every locale's rows via `allLocales`; every
      // other (public) caller stays locale-filtered by omitting it, which
      // defaults to false here.
      ...(allLocales ? {} : { locale }),
      ...statusCondition,
    },
    // No list/collection caller renders the entry body, so exclude the large `content` and `fields` JSON
    // columns from the projection. Multiplied by N locale rows per entry, streaming these was the dominant cost
    // on the nav tree + admin table + blog listings. Single-entry reads keep the full row.
    columns: {
      content: false,
      fields: false,
    },
    orderBy: { createdAt: "desc" },
    limit,
    offset,
    with: buildCmsRelationsQuery(includeRelations),
  });

  return entries.map((entry) => withFeaturedImageUrl(entry as CmsCollectionListItem));
}

async function queryCmsCollectionCount({
  collectionSlug,
  status,
  locale,
  allLocales,
  db,
}: {
  collectionSlug: string;
  status: CmsStatusFilter;
  locale: Locale;
  allLocales: boolean;
  db: CmsQueryClient;
}): Promise<number> {
  const collection = cmsConfig.collections[collectionSlug as CollectionsUnion];
  if (!collection) {
    throw new Error(`Collection "${String(collectionSlug)}" not found in CMS config`);
  }

  const whereConditions = [
    eq(cmsEntryTable.collection, collection.slug as CollectionsUnion),
  ];

  // Admin listing opts into every locale's rows via `allLocales`; every other
  // (public) caller stays locale-filtered.
  if (!allLocales) {
    whereConditions.push(eq(cmsEntryTable.locale, locale));
  }

  const statusCondition = buildStatusSqlCondition(status);
  if (statusCondition) {
    whereConditions.push(statusCondition);
  }

  const result = await db
    .select({ count: count() })
    .from(cmsEntryTable)
    .where(and(...whereConditions));

  return result[0]?.count ?? 0;
}

