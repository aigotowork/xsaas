import type { CmsEntry, CmsEntryVersionSnapshot } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsVersionRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import "server-only";

import { CMS_ENTRY_VERSION_HISTORY_LIMIT } from "@xsaas/app/config/constants.ts";
import { runCmsPostCommitEffect } from "../cache/cms-cache-purge-report";
import type { CmsVersionHistory } from "./contracts";

export function createCmsVersionHistory({ store }: { store: CmsVersionRepo }): CmsVersionHistory {
  /** One `cms_entry_version` row, so the column list is written once for both rows a save can add. */
  function versionRow({
    entryId,
    versionNumber,
    snapshot,
    createdBy,
  }: {
    entryId: string;
    versionNumber: number;
    snapshot: CmsEntryVersionSnapshot;
    createdBy: string;
  }) {
    return {
      entryId,
      versionNumber,
      title: snapshot.title,
      content: snapshot.content,
      fields: snapshot.fields,
      slug: snapshot.slug,
      seoDescription: snapshot.seoDescription,
      status: snapshot.status,
      // A restore of a scheduled version needs this date, or its publish job runs at once.
      publishedAt: snapshot.publishedAt,
      featuredImageId: snapshot.featuredImageId,
      createdBy,
    };
  }

  /**
   * Drops the oldest history rows once an entry holds more than `CMS_ENTRY_VERSION_HISTORY_LIMIT`.
   *
   * A version row carries a full copy of the entry body, so history is unbounded growth priced per
   * save rather than per entry. Deleting by a version-number floor keeps it to one SELECT and one
   * DELETE, whatever the backlog — no `IN (...)` list that grows with it.
   *
   * Version numbers only ever increase, and the manual delete path is the only thing that renumbers,
   * so the floor cannot strand a newer row below it.
   */
  async function pruneCmsEntryVersions(entryId: string): Promise<void> {
    const survivors = await store.versionFloor({ entryId, limit: CMS_ENTRY_VERSION_HISTORY_LIMIT });

    const oldestKept = survivors.at(-1);

    if (survivors.length < CMS_ENTRY_VERSION_HISTORY_LIMIT || oldestKept === undefined) {
      return;
    }

    await store.pruneBelow({ entryId, floor: oldestKept });
  }

  /**
   * Appends one `cms_entry_version` row for a change already written to `cms_entry`, then prunes.
   *
   * Every writer comes through here — the editor, the internal admin API, the publish timer, and the
   * revert path — so history reads the same whichever one made the change. `createdBy` defaults to the
   * entry's author, which is what the schema tracks for a save; a revert passes the restored author.
   */
  async function recordCmsEntryVersion({
    existingEntry,
    snapshot,
    createdBy,
  }: {
    existingEntry: CmsEntry;
    snapshot: CmsEntryVersionSnapshot;
    createdBy?: string;
  }): Promise<void> {
    const latestVersion = await store.latestVersion(existingEntry.id);

    // Version 1 snapshots the pre-change state because entry creation skips duplicate history. Both
    // rows go in one insert: a first save that wrote only the pre-change row would lose a version.
    const rows = [
      ...(latestVersion
        ? []
        : [versionRow({
          entryId: existingEntry.id,
          versionNumber: 1,
          snapshot: existingEntry,
          createdBy: existingEntry.createdBy,
        })]),
      versionRow({
        entryId: existingEntry.id,
        versionNumber: (latestVersion?.versionNumber ?? 1) + 1,
        snapshot,
        createdBy: createdBy ?? existingEntry.createdBy,
      }),
    ];

    await store.appendVersions({ rows });

    // Post-commit: the save and its history row are already written, so a prune failure must not
    // surface as a failed save. The next save prunes what this one could not.
    await runCmsPostCommitEffect({ effect: "version", run: () => pruneCmsEntryVersions(existingEntry.id) });
  }

  return { recordCmsEntryVersion, pruneCmsEntryVersions };
}
