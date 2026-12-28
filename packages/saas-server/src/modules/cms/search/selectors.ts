import type { JSONContent } from "@tiptap/core";
import { cmsConfig, type CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { CACHE_TAGS } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";
import { DOCS_BASE_PATH, DOCS_SLUG } from "../navigation/docs-config";
import { extractTextFromContent } from "../rendering/extract-text-from-content";
import { getCmsCollectionNavigationKey } from "../navigation/cms-navigation-config";
import { tokenizeSearchQuery } from "./search-tokens";
interface CmsSearchCollectionConfig { slug: CollectionsUnion; navigationKey: string | null; fallbackBasePath: string | null; }
/** Every collection a fork turned search on for. The one list the rebuild and the cache purge share. */
export function getSearchableCollections(): CollectionsUnion[] {
  return Object.entries(cmsConfig.collections)
    .filter(([, collection]) => "enableSearch" in collection && collection.enableSearch)
    .map(([slug]) => slug as CollectionsUnion);
}

export function isCollectionSearchEnabled(collectionSlug: CollectionsUnion): boolean {
  return Object.values(cmsConfig.collections).some(
    (collection) =>
      collection.slug === collectionSlug
      && "enableSearch" in collection
      && collection.enableSearch
  );
}

export function normalizeSearchBody(content: JSONContent): string {
  return extractTextFromContent(content).replace(/\s+/g, " ").trim();
}

export function buildCmsSearchMatchQuery(query: string): string | null {
  const tokens = tokenizeSearchQuery(query);

  if (tokens.length === 0) {
    return null;
  }

  return tokens.map((token) => `${token}*`).join(" AND ");
}

export function getCmsSearchCollectionConfig(collectionSlug: CollectionsUnion): CmsSearchCollectionConfig {
  const collection = Object.values(cmsConfig.collections).find(
    (collectionConfig) => collectionConfig.slug === collectionSlug
  );

  if (!collection) {
    throw new Error(`Unsupported CMS collection "${collectionSlug}"`);
  }

  const navigationKey = getCmsCollectionNavigationKey(collectionSlug);
  const fallbackBasePath = collectionSlug === DOCS_SLUG ? DOCS_BASE_PATH : null;

  return {
    slug: collectionSlug,
    navigationKey,
    fallbackBasePath,
  };
}

/** The search cache tags of one collection, or of every searchable one. */
export function getCmsSearchCacheTags(collectionSlug?: CollectionsUnion): string[] {
  const collectionSlugs = collectionSlug ? [collectionSlug] : getSearchableCollections();

  return collectionSlugs.map((slug) => CACHE_TAGS.cmsSearchCollection(slug));
}

