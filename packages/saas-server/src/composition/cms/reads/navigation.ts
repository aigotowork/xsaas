import type { CmsNavigationRedirect, CmsStatusFilter, CmsIconBodyByKey } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";
import { cache } from "react";
import { CMS_DATA_CACHE_TTL } from "@xsaas/saas-server/runtime/policy/cache/data-cache.ts";
import { type CmsNavigationKey } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { getDB, getReadReplicaDB } from "@xsaas/saas-cloudflare/database/index.ts";

import { getCmsCollection, getFreshCmsCollection } from "./entry";
import { normalizeCmsResolvedPath } from "@xsaas/saas-server/modules/cms/navigation/cms-paths.ts";
import { selectNavigationRootPath } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-tree.ts";
import { createCmsNavigationTreeReader, type CmsNavigationTreeNode, type CmsNavigationTreeResult } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-tree-query.ts";
import { createCmsNavigationRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { createNavigationMemo } from "@xsaas/saas-server/modules/cms/navigation/navigation-memos.ts";
import { CACHE_TAGS, setCacheScope } from "@xsaas/saas-cloudflare/runtime/cache.ts";

import { DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";
import type { GetCmsNavigationTreeParams } from "@xsaas/saas-server/modules/cms/navigation/contracts.ts";
const CMS_NAVIGATION_TREE_MEMO_ENTRIES = 16;
function createTreeReader() { return createCmsNavigationTreeReader({ store: createCmsNavigationRepo({ db: () => getDB() }), entries: { getFreshCmsCollection } }); }
export function getFreshCmsNavigationTree(input: Parameters<ReturnType<typeof createTreeReader>["getFreshCmsNavigationTree"]>[0]) { return createTreeReader().getFreshCmsNavigationTree(input); }
export function getFreshCmsNavigationWithEntries(input: Parameters<ReturnType<typeof createTreeReader>["getFreshCmsNavigationWithEntries"]>[0]) { return createTreeReader().getFreshCmsNavigationWithEntries(input); }
export function getFreshCmsNavigationLivePageCount(input: { navigationKey: CmsNavigationKey }) { return createTreeReader().getFreshCmsNavigationLivePageCount(input); }
async function getCachedCmsNavigationTree(
  navigationKey: CmsNavigationKey,
  status: CmsStatusFilter,
  locale: Locale,
): Promise<CmsNavigationTreeResult> {
  "use cache: remote";
  setCacheScope({
    tags: [
      CACHE_TAGS.cmsNavigation(navigationKey),
    ],
    ttl: CMS_DATA_CACHE_TTL,
  });

  return createTreeReader().queryCmsNavigationTree({ navigationKey, status, locale, readCollection: getCmsCollection });
}

// The docs tree is the largest of the hot entries, so a warm isolate keeps it in memory. The three
// arguments are the primitives the cache key uses, so the default key covers them, and the docs page
// asks for the tree from the sidebar, the slug resolver, and the header root path in one render.
// `getCmsNavigationRootPath` reads through here and needs no memo of its own.
const cmsNavigationTreeMemo = createNavigationMemo({
  build: getCachedCmsNavigationTree,
  maxEntries: CMS_NAVIGATION_TREE_MEMO_ENTRIES,
  dedupePerRequest: true,
});

export async function getCmsNavigationTree({
  navigationKey,
  status = CMS_ENTRY_STATUS.PUBLISHED,
  locale = DEFAULT_LOCALE,
}: GetCmsNavigationTreeParams): Promise<CmsNavigationTreeNode[]> {
  return (await cmsNavigationTreeMemo.read(navigationKey, status, locale)).nodes;
}

/**
 * The icon markup the same tree names, keyed by Iconify key. Reads the entry `getCmsNavigationTree`
 * reads, so asking for both on one path costs one D1 query, not two.
 */
export async function getCmsNavigationIconBodies({
  navigationKey,
  status = CMS_ENTRY_STATUS.PUBLISHED,
  locale = DEFAULT_LOCALE,
}: GetCmsNavigationTreeParams): Promise<CmsIconBodyByKey> {
  return (await cmsNavigationTreeMemo.read(navigationKey, status, locale)).iconBodyByKey;
}

export async function getCmsNavigationRedirectByPath({
  navigationKey,
  path,
}: {
  navigationKey: CmsNavigationKey;
  path: string;
}): Promise<CmsNavigationRedirect | null> {
  const normalizedPath = normalizeCmsResolvedPath(path);

  return getCachedCmsNavigationRedirectByPathOnce(navigationKey, normalizedPath);
}

async function getCachedCmsNavigationRedirectByPath(
  navigationKey: CmsNavigationKey,
  normalizedPath: string,
): Promise<CmsNavigationRedirect | null> {
  "use cache: remote";
  setCacheScope({
    tags: [
      CACHE_TAGS.cmsRedirect(navigationKey),
    ],
    ttl: CMS_DATA_CACHE_TTL,
  });

  return createCmsNavigationRepo({ db: () => getReadReplicaDB() }).readRedirect({ navigationKey, path: normalizedPath });
}

// Declared after the cached function it wraps: the `"use cache"` transform rewrites that
// declaration into a `const`, so a wrapper placed above it would read it in the temporal dead zone.
const getCachedCmsNavigationRedirectByPathOnce = cache(getCachedCmsNavigationRedirectByPath);

// Walks the whole tree, so the header and the docs slug resolver share one walk per request too.
const getCachedCmsNavigationRootPath = cache(async (
  navigationKey: CmsNavigationKey,
): Promise<string | null> => {
  const tree = await getCmsNavigationTree({
    navigationKey,
    status: CMS_ENTRY_STATUS.PUBLISHED,
  });

  // The tree is pruned to live entries, so every page node in it is live.
  return selectNavigationRootPath({ nodes: tree, isLivePage: (node) => node.entry !== null });
});

export function getCmsNavigationRootPath({
  navigationKey,
}: {
  navigationKey: CmsNavigationKey;
}): Promise<string | null> {
  return getCachedCmsNavigationRootPath(navigationKey);
}

