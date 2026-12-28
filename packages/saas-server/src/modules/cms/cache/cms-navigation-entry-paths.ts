import type { CmsEntryRef } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsCacheRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import "server-only";

import type { CmsNavigationKey } from "@xsaas/app/config/cms-collections.ts";

import { getCmsCollectionNavigationKey } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-config.ts";
import type { CmsPathReader } from "../contracts";
export function createCmsPathReader({ store }: { store: Pick<CmsCacheRepo, "readNavigationPaths" | "readNavigationPagePaths"> }): CmsPathReader {
  /**
   * The public paths of entries whose URL lives in a navigation tree rather than in a `previewUrl`.
   *
   * The docs collection is the case: `cmsEntryPagePath` returns `null` for it, so the purge would
   * otherwise never name the entry's own page. Read straight from D1 rather than through
   * `getCmsNavigationTree`, because the cached tree is filtered by publish status: an unpublish would
   * resolve no path exactly when the purge matters most. Never throws.
   *
   * The injected store keeps database and Worker bindings outside this path selector.
   */
  async function getCmsNavigationEntryPaths({
    entries,
  }: {
    entries: CmsEntryRef[];
  }): Promise<string[]> {
    const slugsByNavigationKey = new Map<CmsNavigationKey, Set<string>>();

    for (const entry of entries) {
      const navigationKey = getCmsCollectionNavigationKey(entry.collection);

      if (!navigationKey) {
        continue;
      }

      const slugs = slugsByNavigationKey.get(navigationKey) ?? new Set<string>();
      slugs.add(entry.slug);
      slugsByNavigationKey.set(navigationKey, slugs);
    }

    if (slugsByNavigationKey.size === 0) {
      return [];
    }

    try {
      const lookup = store.readNavigationPaths;
      const paths = new Set<string>();

      for (const [navigationKey, slugs] of slugsByNavigationKey) {
        for (const path of await lookup({ navigationKey, slugs: Array.from(slugs) })) {
          paths.add(path);
        }
      }

      return Array.from(paths);
    } catch (error) {
      // Best effort, like every other purge on this path: a failed lookup falls back to the TTL.
      console.error("Navigation entry path lookup failed", error);
      return [];
    }
  }

  /**
   * Every resolved path in the given navigation trees, in any publish status. Each page under a tree
   * bakes its sidebar, so the purge names all of them. Straight from D1 for the reason above, and
   * never throws.
   */
  async function getCmsNavigationPagePaths({
    navigationKeys,
  }: {
    navigationKeys: CmsNavigationKey[];
  }): Promise<string[]> {
    if (navigationKeys.length === 0) {
      return [];
    }

    try {
      const paths = await store.readNavigationPagePaths({ navigationKeys });

      return Array.from(new Set(paths));
    } catch (error) {
      console.error("Navigation page path lookup failed", error);
      return [];
    }
  }

  return { getCmsNavigationEntryPaths, getCmsNavigationPagePaths };
}
