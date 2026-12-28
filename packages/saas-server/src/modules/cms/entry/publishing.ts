import type { CmsEntry } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";

import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { hasCmsCachePurgeFailed, reportCmsContentCommitted, runCmsPostCommitEffect } from "@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts";

import {
  getPublishStateChange,
  type PublishStateChange,
} from "@xsaas/saas-server/modules/cms/cache/cms-invalidation-scopes.ts";

import type { CmsPublishingService, CmsPublishingDependencies } from "../contracts";
export function createCmsPublishingService({ store, assertCmsEnabled, schedule, cache: { invalidateEntryAndCollection }, search, history: { recordCmsEntryVersion }, now: clock }: CmsPublishingDependencies): CmsPublishingService {
  /**
   * Publish state of a CMS entry: its timer, the history row every status change leaves behind, and
   * the effects a row going live must have. Kept out of `mutations.ts` because reaching that module
   * drags the editor extension tree into the Worker API bundle and the OpenAPI generator's graph.
   */

  function getCmsPublishJobDedupeKey(entryId: string): string {
    return `cms-entry:${entryId}`;
  }

  async function deleteCmsPublishSchedule(entryId: string): Promise<void> {
    await schedule.remove({ dedupeKey: getCmsPublishJobDedupeKey(entryId) });
  }

  async function syncCmsPublishSchedule(
    entry: Pick<CmsEntry, "id" | "status" | "publishedAt" | "updateCounter">
  ): Promise<void> {
    assertCmsEnabled();

    if (entry.status !== CMS_ENTRY_STATUS.SCHEDULED || !entry.publishedAt) {
      await deleteCmsPublishSchedule(entry.id);
      return;
    }

    await schedule.schedule({
      dedupeKey: getCmsPublishJobDedupeKey(entry.id),
      payload: {
        entryId: entry.id,
        planRevision: entry.updateCounter ?? 0,
        scheduledAt: entry.publishedAt.toISOString(),
      },
      runAt: entry.publishedAt,
    });
  }

  /**
   * Reindex and invalidate after publication in timer/API invocations without framework request scope.
   * Framework path completion belongs to `completeCmsAction` in the Vinext adapter.
   */
  async function finalizePublishedEntry({
    entry,
    publishStateChange,
  }: {
    entry: CmsEntry;
    // `null` when the row was published before: a retry changes no header link.
    publishStateChange: PublishStateChange | null;
  }): Promise<boolean> {
    const searchSucceeded = await runCmsPostCommitEffect({ effect: "search", run: () => search.syncCmsEntrySearch({
      entryId: entry.id,
      collection: entry.collection,
      slug: entry.slug,
      title: entry.title,
      seoDescription: entry.seoDescription,
      content: entry.content,
    }) });

    const cacheSucceeded = await runCmsPostCommitEffect({ effect: "cache", run: async () => {
      const outcome = await invalidateEntryAndCollection({
        collectionSlug: entry.collection,
        slug: entry.slug,
        warm: true,
        publishStateChange,
        ...(publishStateChange === null ? { purgeSiteHeader: true } : {}),
      });
      if (outcome && hasCmsCachePurgeFailed(outcome)) {
        throw new Error("CMS cache purge failed");
      }
    } });
    return searchSucceeded && cacheSucceeded;
  }

  /**
   * Publish an entry immediately, whatever status it currently holds. `publishedAt` is stamped only
   * when the entry has none, so re-publishing an archived entry keeps its original date.
   *
   * Returns null when no such entry exists, so the caller decides the refusal.
   */
  async function publishCmsEntryNow({
    entryId,
    now = clock(),
  }: {
    entryId: string;
    now?: Date;
  }): Promise<CmsEntry | null> {
    assertCmsEnabled();
    const existingEntry = await store.findEntry({ id: entryId });

    if (!existingEntry) {
      return null;
    }

    if (existingEntry.status === CMS_ENTRY_STATUS.PUBLISHED) {
      reportCmsContentCommitted();
      await runCmsPostCommitEffect({ effect: "schedule", run: () => deleteCmsPublishSchedule(entryId) });
      await finalizePublishedEntry({ entry: existingEntry, publishStateChange: null });
      return existingEntry;
    }

    const updatedEntry = await store.publishCompareAndSet({ entry: existingEntry, ...(existingEntry.publishedAt ? {} : { publishedAt: now }) });

    if (!updatedEntry) {
      return null;
    }

    reportCmsContentCommitted();
    await runCmsPostCommitEffect({ effect: "version", run: () => recordCmsEntryVersion({
      existingEntry,
      snapshot: {
        title: existingEntry.title,
        content: existingEntry.content,
        fields: existingEntry.fields,
        slug: existingEntry.slug,
        seoDescription: existingEntry.seoDescription,
        status: CMS_ENTRY_STATUS.PUBLISHED,
        publishedAt: updatedEntry.publishedAt,
        featuredImageId: existingEntry.featuredImageId,
      },
    }) });

    // A scheduled entry that is published by hand must not also fire its timer later.
    await runCmsPostCommitEffect({ effect: "schedule", run: () => deleteCmsPublishSchedule(entryId) });
    await finalizePublishedEntry({
      entry: updatedEntry,
      publishStateChange: getPublishStateChange({
        statusBefore: existingEntry.status,
        statusAfter: updatedEntry.status,
      }),
    });

    return updatedEntry;
  }

  return { deleteCmsPublishSchedule, syncCmsPublishSchedule, finalizePublishedEntry, publishCmsEntryNow };
}
