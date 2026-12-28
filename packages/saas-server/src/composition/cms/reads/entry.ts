import type { CmsCollectionListItem, CmsStatusFilter, CmsIncludeRelations } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";
import { cache } from "react";
import { getDB, getReadReplicaDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { CMS_DATA_CACHE_TTL } from "@xsaas/saas-server/runtime/policy/cache/data-cache.ts";
import { CACHE_TAGS, setCacheScope } from "@xsaas/saas-cloudflare/runtime/cache.ts";
import { cmsConfig, type CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

import { createCmsEntryReader } from "@xsaas/saas-server/modules/cms/entry/reader.ts";
import { createCmsEntryReadRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import type { GetCmsEntryBySlugResult } from "@xsaas/saas-server/modules/cms/entry/types.ts";
import type { CmsEntryReader } from "@xsaas/saas-server/modules/cms/entry/contracts.ts";

function primary() { return createCmsEntryReadRepo({ db: () => getDB() }); }
function replica() { return createCmsEntryReadRepo({ db: () => getReadReplicaDB() }); }
export function createApplicationCmsEntryReader(): CmsEntryReader {
  return createCmsEntryReader({ primary: primary(), findById: ({ id, includeRelations }) => getFreshCmsEntryById(id, serializeCmsIncludeRelations(includeRelations)), cached: {
    readCollection: ({ collectionSlug, status, includeRelations, locale, allLocales, limit, offset }) => getCachedCmsCollectionOnce(collectionSlug, status, serializeCmsIncludeRelations(includeRelations), locale, allLocales, limit, offset),
    countCollection: ({ collectionSlug, status, locale, allLocales }) => getCachedCmsCollectionCountOnce(collectionSlug, status, locale, allLocales),
    findBySlug: ({ collectionSlug, slug, status, includeRelations, locale }) => getCachedCmsEntryBySlugOnce(collectionSlug, slug, status, serializeCmsIncludeRelations(includeRelations), locale),
    listPublishedLocales: ({ collectionSlug, slug }) => getCachedEntryLocalesOnce(collectionSlug, slug),
  } });
}
export const getCmsCollection: CmsEntryReader["getCmsCollection"] = (input) => createApplicationCmsEntryReader().getCmsCollection(input);
export const getFreshCmsCollection: CmsEntryReader["getFreshCmsCollection"] = (input) => createApplicationCmsEntryReader().getFreshCmsCollection(input);
export const getCmsEntryById: CmsEntryReader["getCmsEntryById"] = (input) => createApplicationCmsEntryReader().getCmsEntryById(input);
export const getCmsEntryBySlug: CmsEntryReader["getCmsEntryBySlug"] = (input) => createApplicationCmsEntryReader().getCmsEntryBySlug(input);
export const getEntryLocales: CmsEntryReader["getEntryLocales"] = (input) => createApplicationCmsEntryReader().getEntryLocales(input);

async function getCachedCmsCollection(
  collectionSlug: string,
  status: CmsStatusFilter,
  includeRelationsKey: string,
  locale: Locale,
  allLocales: boolean,
  limit?: number,
  offset?: number,
): Promise<CmsCollectionListItem[]> {
  "use cache: remote";
  setCacheScope({
    tags: [CACHE_TAGS.cmsCollection(collectionSlug)],
    ttl: CMS_DATA_CACHE_TTL,
  });

  return replica().readCollection({ collectionSlug, status, includeRelations: deserializeCmsIncludeRelations(includeRelationsKey), locale, allLocales, limit, offset });
}

// Vinext runs no in-request dedupe for `"use cache"`: two callers in one render each pay the KV get
// plus its tag reads, and on a miss each repeats the D1 work. React `cache` collapses them into one
// in-flight promise per argument set, and simply passes through outside a render (API, MCP, queue).
const getCachedCmsCollectionOnce = cache(getCachedCmsCollection);

async function getCachedCmsCollectionCount(
  collectionSlug: string,
  status: CmsStatusFilter,
  locale: Locale,
  allLocales: boolean,
): Promise<number> {
  "use cache: remote";
  setCacheScope({
    tags: [CACHE_TAGS.cmsCollectionCount(collectionSlug)],
    ttl: CMS_DATA_CACHE_TTL,
  });

  return replica().countCollection({ collectionSlug, status, locale, allLocales });
}

const getCachedCmsCollectionCountOnce = cache(getCachedCmsCollectionCount);

const getFreshCmsEntryById = cache(async (id: string, includeRelationsKey: string) => primary().findById({ id, includeRelations: deserializeCmsIncludeRelations(includeRelationsKey) }));

async function getCachedCmsEntryBySlug(
  collectionSlug: string,
  slug: string,
  status: CmsStatusFilter,
  includeRelationsKey: string,
  locale: Locale,
): Promise<GetCmsEntryBySlugResult | null> {
  "use cache: remote";
  const includeRelations = deserializeCmsIncludeRelations(includeRelationsKey);
  const collection = cmsConfig.collections[collectionSlug as CollectionsUnion];
  if (!collection) {
    throw new Error(`Collection "${String(collectionSlug)}" not found in CMS config`);
  }

  setCacheScope({
    tags: [
      CACHE_TAGS.cmsEntry({
        collectionSlug: collection.slug,
        slug,
      }),
    ],
    ttl: CMS_DATA_CACHE_TTL,
  });

  return replica().findBySlug({ collectionSlug, slug, status, includeRelations, locale });
}

const getCachedCmsEntryBySlugOnce = cache(getCachedCmsEntryBySlug);

async function getCachedEntryLocales(
  collectionSlug: string,
  slug: string,
): Promise<string[]> {
  "use cache: remote";

  setCacheScope({
    tags: [
      CACHE_TAGS.cmsEntry({
        collectionSlug,
        slug,
      }),
    ],
    ttl: CMS_DATA_CACHE_TTL,
  });

  return replica().listPublishedLocales({ collectionSlug, slug });
}

const getCachedEntryLocalesOnce = cache(getCachedEntryLocales);

function serializeCmsIncludeRelations(includeRelations?: CmsIncludeRelations): string {
  return JSON.stringify(includeRelations ?? null);
}

function deserializeCmsIncludeRelations(value: string): CmsIncludeRelations | undefined {
  return JSON.parse(value) ?? undefined;
}

