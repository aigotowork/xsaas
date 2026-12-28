import "server-only";
import { eq } from "drizzle-orm";
import { cmsEntryTable } from "@xsaas/app/db/schema.ts";
import { CMS_AUTHOR_COLUMNS, getCmsImagePublicUrl, CMS_STATUS_FILTER_ALL, type CmsStatusFilter } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsIncludeRelations } from "@xsaas/saas-server/modules/cms/model/index.ts";

export function buildStatusWhereCondition(status: CmsStatusFilter) {
  if (status === CMS_STATUS_FILTER_ALL) {
    return undefined;
  }

  return {
    status,
  };
}

// The SQL-builder form of `buildStatusWhereCondition`, for `select().where(and(...))` queries.
export function buildStatusSqlCondition(status: CmsStatusFilter) {
  return status === CMS_STATUS_FILTER_ALL ? undefined : eq(cmsEntryTable.status, status);
}

export function buildCmsRelationsQuery(includeRelations?: CmsIncludeRelations) {
  // oxlint-disable-next-line typescript/no-explicit-any
  const relations = {} as Record<string, any>;

  if (includeRelations?.createdByUser) {
    relations.createdByUser = { columns: CMS_AUTHOR_COLUMNS };
  }

  if (includeRelations?.media) {
    relations.entryMedia = {
      orderBy: { position: "asc" },
      with: {
        media: true,
      },
    };
  }

  if (includeRelations?.tags) {
    relations.tags = {
      with: {
        tag: true,
      },
    };
  }

  // Always include featured image if present
  relations.featuredImage = true;

  return relations;
}

// Generic over the entry shape so it serves both the full `GetCmsCollectionResult`
// and the body-stripped `CmsCollectionListItem` — it only touches the featured-image
// fields, which both types share.
export function withFeaturedImageUrl<
  T extends {
    featuredImage?: { bucketKey: string } | null;
    featuredImageUrl?: string | null;
  },
>(entry: T): T {
  if (entry.featuredImage?.bucketKey) {
    entry.featuredImageUrl = getCmsImagePublicUrl(entry.featuredImage.bucketKey);
  }

  return entry;
}
