import type { CmsEntry } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";

import { runCmsPostCommitEffect } from "../cache/cms-cache-purge-report";
import type { CmsGroupService, CmsGroupDependencies } from "../contracts";
export function createCmsGroupService({ store, search }: CmsGroupDependencies): CmsGroupService {
  /**
   * The locale rows of one entry share `(collection, slug)`; the slug is the group key. So a rename
   * must move every row together, or the rows on the old slug split off into a separate entry.
   * `updateCmsEntry` and the version restore both use these rules.
   */

  /** Refuses a new slug that another group already holds. Call it before the rename. */
  async function assertCmsSlugAvailable({
    collection,
    slug,
  }: {
    collection: CmsEntry["collection"];
    slug: string;
  }): Promise<void> {
    const conflictingEntry = await store.findEntry({ collection, slug });

    if (conflictingEntry) {
      throw new Error(`Entry with slug "${slug}" already exists in collection "${collection}"`);
    }
  }

  /** Re-indexes locale rows and returns that one read for rescheduling renamed siblings. */
  async function syncCmsGroupSearch({
    collection,
    slug,
  }: {
    collection: CmsEntry["collection"];
    slug: string;
  }): Promise<CmsEntry[]> {
    const rows = await store.listGroup({ collection, slug });

    // Search failures must not prevent callers from rescheduling these same revisions.
    for (const row of rows) {
      await runCmsPostCommitEffect({ effect: "search", run: () => search.syncCmsEntrySearch({
        entryId: row.id,
        collection: row.collection,
        slug: row.slug,
        title: row.title,
        seoDescription: row.seoDescription,
        content: row.content,
      }) });
    }
    return rows;
  }

  return { assertCmsSlugAvailable, syncCmsGroupSearch };
}
