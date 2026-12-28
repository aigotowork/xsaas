import type { CmsCollectionListItem, CmsNavigationItem } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { type CmsNavigationKey } from "@xsaas/app/config/cms-collections.ts";

import { CMS_ENTRY_STATUS, type CmsStatusFilter, CMS_NAVIGATION_NODE_TYPES, type CmsIconBody, type CmsIconBodyByKey } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { hydrateCmsNavigationPaths } from "@xsaas/saas-server/modules/cms/navigation/cms-paths.ts";
import { isSafeIconMarkup } from "@xsaas/saas-server/modules/cms/icons/cms-icon-rules.ts";
import { getCmsNavigationConfig } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-config.ts";
import { assembleNavigationTree } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-tree.ts";

import { DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";

// `iconBody` is deliberately absent: a tree crosses to the client whole, and one copy of the SVG
// per row is the same payload mistake `CmsCollectionListItem` drops `content` to avoid. The bodies
// travel beside the tree, deduped by key — see `getCmsNavigationIconBodies`.
export interface CmsNavigationTreeNode extends Omit<CmsNavigationItem, "iconBody"> {
  entry: CmsCollectionListItem | null;
  children: CmsNavigationTreeNode[];
}

/** What one cached read of a navigation tree holds: the nodes, and the icon markup they name. */
export interface CmsNavigationTreeResult {
  nodes: CmsNavigationTreeNode[];
  iconBodyByKey: CmsIconBodyByKey;
}

export function getNavigationCollectionSlug(navigationKey: CmsNavigationKey) {
  return getCmsNavigationConfig(navigationKey).collectionSlug;
}

// The one depth-first walk over a navigation tree — exported so callers outside this module
// (sitemap, llms.txt) filter a flat list instead of hand-rolling a second traversal.
export function flattenCmsNavigationTree(
  nodes: CmsNavigationTreeNode[],
): CmsNavigationTreeNode[] {
  return nodes.flatMap((node) => [node, ...flattenCmsNavigationTree(node.children)]);
}

function buildTree({
  items,
  entryById,
  localizedEntryByTranslationKey,
  locale = DEFAULT_LOCALE,
}: {
  items: CmsNavigationItem[];
  entryById: Map<string, CmsCollectionListItem>;
  // `entryId` is a fixed FK to the default-locale row; translations are
  // separate rows sharing (collection, slug) with a different `id`. This optional
  // `${collection}::${slug}`-keyed map supplies the locale row for `node.entry`.
  localizedEntryByTranslationKey?: Map<string, CmsCollectionListItem>;
  // Overlays `titleTranslations[locale]` onto GROUP/header titles for non-default
  // locales. PAGE nodes still borrow the linked entry's translated title via
  // getNavigationNodeDisplayTitle, so this only fills nodes with no linked entry.
  locale?: Locale;
}): CmsNavigationTreeNode[] {
  const nodeMap = new Map<string, CmsNavigationTreeNode>(
    items.map((item) => {
      const anchorEntry = item.entryId ? entryById.get(item.entryId) ?? null : null;
      const localizedEntry = anchorEntry && localizedEntryByTranslationKey
        ? localizedEntryByTranslationKey.get(`${anchorEntry.collection}::${anchorEntry.slug}`) ?? null
        : anchorEntry;

      const localizedTitle = locale !== DEFAULT_LOCALE
        ? item.titleTranslations?.[locale] ?? item.title
        : item.title;

      const { iconBody: __iconBody, ...node } = item;

      return [
        item.id,
        {
          ...node,
          title: localizedTitle,
          entry: localizedEntry,
          children: [],
        },
      ];
    })
  );

  return assembleNavigationTree(nodeMap);
}

function pruneNavigationTree(nodes: CmsNavigationTreeNode[]): CmsNavigationTreeNode[] {
  return nodes.flatMap((node) => {
    const children = pruneNavigationTree(node.children);

    if (node.nodeType === CMS_NAVIGATION_NODE_TYPES.PAGE && !node.entry) {
      return children;
    }

    return [{ ...node, children }];
  });
}

/**
 * One entry per icon key, from the unpruned rows, so every locale gets the same full map. Sanitize
 * again on the way out: the save-time rule may have tightened. The `typeof` guard drops a row of an
 * older shape with no `markup`; that row loses its icon, but every page of the navigation renders.
 */
function collectIconBodies(items: CmsNavigationItem[]): CmsIconBodyByKey {
  const iconBodyByKey: Record<string, CmsIconBody> = {};

  for (const item of items) {
    const markup = item.iconBody?.markup;

    if (item.icon && typeof markup === "string" && !iconBodyByKey[item.icon] && isSafeIconMarkup(markup)) {
      iconBodyByKey[item.icon] = item.iconBody as CmsIconBody;
    }
  }

  return iconBodyByKey;
}

import type { CmsEntryReader } from "../entry/contracts";
import type { CmsNavigationAdminReader, CmsNavigationReader, CmsNavigationWithEntries } from "./contracts";
import type { CmsNavigationRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
export function createCmsNavigationTreeReader({ store, entries: { getFreshCmsCollection } }: { store: Pick<CmsNavigationRepo, "readItems">; entries: Pick<CmsEntryReader, "getFreshCmsCollection"> }): Pick<CmsNavigationReader, "getFreshCmsNavigationTree" | "getFreshCmsNavigationLivePageCount"> & CmsNavigationAdminReader & { queryCmsNavigationTree(input: CmsNavigationTreeQuery): Promise<CmsNavigationTreeResult> } {
  /**
   * The number of live pages in a navigation, straight from D1. The invalidation pipeline asks it
   * just after a write, when the cached tree can still hold the state before the write.
   */
  async function getFreshCmsNavigationLivePageCount({
    navigationKey,
  }: {
    navigationKey: CmsNavigationKey;
  }): Promise<number> {
    const { nodes } = await getFreshCmsNavigationTree({
      navigationKey,
      status: CMS_ENTRY_STATUS.PUBLISHED,
    });

    // The tree is pruned to live entries, so every page node in it is live.
    return flattenCmsNavigationTree(nodes)
      .filter((node) => node.nodeType === CMS_NAVIGATION_NODE_TYPES.PAGE)
      .length;
  }

  /**
   * A navigation tree straight from D1, for admin screens and the invalidation pipeline. The cached
   * tree and its collection read can still serve the state before a write for about 2 minutes.
   */
  function getFreshCmsNavigationTree({
    navigationKey,
    status,
  }: {
    navigationKey: CmsNavigationKey;
    status: CmsStatusFilter;
  }): Promise<CmsNavigationTreeResult> {
    return queryCmsNavigationTree({
      navigationKey,
      status,
      locale: DEFAULT_LOCALE,
      readCollection: getFreshCmsCollection,
    });
  }

  // One build for the cached tree and the fresh tree, so both apply the same live rule.
  async function queryCmsNavigationTree(input: CmsNavigationTreeQuery): Promise<CmsNavigationTreeResult> {
    return (await readTreeWithEntries(input)).tree;
  }

  function getFreshCmsNavigationWithEntries({ navigationKey, status }: { navigationKey: CmsNavigationKey; status: CmsStatusFilter }): Promise<CmsNavigationWithEntries> {
    return readTreeWithEntries({ navigationKey, status, locale: DEFAULT_LOCALE, readCollection: getFreshCmsCollection });
  }

  async function readTreeWithEntries({
    navigationKey,
    status,
    locale,
    readCollection,
  }: CmsNavigationTreeQuery): Promise<CmsNavigationWithEntries> {
    // Not the replica client: the first read after a save refills the cache, and a replica that still
    // lags the save would cache the old tree.
    const collectionSlug = getNavigationCollectionSlug(navigationKey);
    const isNonDefaultLocale = locale !== DEFAULT_LOCALE;

    // `entryId` is a fixed FK to the default-locale anchor row (see `buildTree`); a non-default locale
    // also reads its own rows. No author relation: no tree reader renders one, and the author purge
    // (`cms-author-cache-invalidation.ts`) skips a user with no published entry.
    const [items, anchorEntries, localizedEntries] = await Promise.all([
      store.readItems({ navigationKey }),
      readCollection({
        collectionSlug,
        status,
        locale: DEFAULT_LOCALE,
        includeRelations: { tags: true },
      }),
      isNonDefaultLocale
        ? readCollection({
            collectionSlug,
            status,
            locale,
            includeRelations: { tags: true },
          })
        : Promise.resolve<CmsCollectionListItem[]>([]),
    ]);

    const tree = buildTree({
      items: hydrateCmsNavigationPaths({ items, basePath: getCmsNavigationConfig(navigationKey).basePath }),
      entryById: new Map(anchorEntries.map((entry) => [entry.id, entry])),
      localizedEntryByTranslationKey: isNonDefaultLocale
        ? new Map(localizedEntries.map((entry) => [`${entry.collection}::${entry.slug}`, entry]))
        : undefined,
      locale,
    });
    return {
      tree: { nodes: pruneNavigationTree(tree), iconBodyByKey: collectIconBodies(items) },
      entries: anchorEntries,
    };
  }

  return { getFreshCmsNavigationTree, getFreshCmsNavigationWithEntries, getFreshCmsNavigationLivePageCount, queryCmsNavigationTree };
}

interface CmsNavigationTreeQuery {
  navigationKey: CmsNavigationKey;
  status: CmsStatusFilter;
  locale: Locale;
  readCollection: CmsEntryReader["getCmsCollection"];
}
