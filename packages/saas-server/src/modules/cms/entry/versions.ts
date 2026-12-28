import type { CmsEntry, CmsEntryVersion, CmsEntryVersionListItem, CmsEntryStatus } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";

import { cache } from "react";

import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { reportCmsContentCommitted, runCmsPostCommitEffect } from "@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts";

import { getPublishStateChange } from "@xsaas/saas-server/modules/cms/cache/cms-invalidation-scopes.ts";

import {
  deleteCmsEntryVersionParamsSchema,
  getCmsEntryVersionsParamsSchema,
  revertCmsEntryToVersionParamsSchema,
} from "@xsaas/saas-server/modules/cms/entry/schemas.ts";

import type { z } from "@xsaas/saas-server/contracts/validation.ts";

import type { RevertedCmsEntry, CmsVersionService } from "./contracts";
import type { CmsVersionDependencies } from "../contracts";
export function createCmsVersionService({ store, entries, assertCmsEnabled, cache: { invalidateEntryAndCollection }, search, publishing: { syncCmsPublishSchedule }, groups: { assertCmsSlugAvailable, syncCmsGroupSearch }, history: { recordCmsEntryVersion }, media: { syncEntryMediaRelationships }, now }: CmsVersionDependencies): CmsVersionService {
  const getCmsEntryVersions = cache(async (
    entryId: z.output<typeof getCmsEntryVersionsParamsSchema>
  ): Promise<CmsEntryVersionListItem[]> => {
    assertCmsEnabled();
    const validated = getCmsEntryVersionsParamsSchema.parse(entryId);

    return store.listVersions(validated);
  });

  const getCmsEntryVersionCount = cache(async (
    entryId: z.output<typeof getCmsEntryVersionsParamsSchema>
  ): Promise<number> => {
    assertCmsEnabled();
    const validated = getCmsEntryVersionsParamsSchema.parse(entryId);

    return store.countVersions(validated);
  });

  async function deleteCmsEntryVersion(
    params: z.output<typeof deleteCmsEntryVersionParamsSchema>
  ): Promise<void> {
    assertCmsEnabled();
    const validated = deleteCmsEntryVersionParamsSchema.parse(params);
    const { entryId, versionId } = validated;

    await getEntryVersionOrThrow({ entryId, versionId });

    const latestVersion = await store.latestVersion(entryId);

    if (latestVersion && latestVersion.id === versionId) {
      throw new Error("Cannot delete the latest version. Please create a new version first.");
    }

    const versionCount = await store.countVersions(entryId);

    if (versionCount <= 1) {
      throw new Error("Cannot delete the only version of an entry.");
    }

    await store.deleteVersion({ entryId, versionId });

    if (versionCount === 2) {
      // When pruning history down to the latest snapshot, restart numbering from 1.
      await store.restartVersionNumber(entryId);
    }
  }

  async function revertCmsEntryToVersion(
    params: z.output<typeof revertCmsEntryToVersionParamsSchema>
  ): Promise<RevertedCmsEntry> {
    assertCmsEnabled();
    const validated = revertCmsEntryToVersionParamsSchema.parse(params);
    const { entryId, versionId } = validated;

    const version = await getEntryVersionOrThrow({ entryId, versionId });

    const currentEntry = await entries.findEntry({ id: entryId });

    if (!currentEntry) {
      throw new Error(`Entry "${entryId}" not found`);
    }

    const isSlugChanging = version.slug !== currentEntry.slug;

    if (isSlugChanging) {
      await assertCmsSlugAvailable({ collection: currentEntry.collection, slug: version.slug });
    }

    const publishState = resolveRevertedPublishState({
      status: version.status,
      versionPublishedAt: version.publishedAt,
      currentPublishedAt: currentEntry.publishedAt,
      now: now(),
    });
    const updatedEntry = await entries.updateEntry({
      id: entryId,
      patch: { title: version.title, content: version.content, fields: version.fields, slug: version.slug, seoDescription: version.seoDescription, status: publishState.status, publishedAt: publishState.publishedAt, featuredImageId: version.featuredImageId },
      ...(isSlugChanging ? { renameGroup: { collection: currentEntry.collection, fromSlug: currentEntry.slug, toSlug: version.slug } } : {}),
    });

    if (!updatedEntry) {
      throw new Error(`Entry "${entryId}" no longer exists`);
    }
    reportCmsContentCommitted();

    // A revert appends a new linear history point instead of rewriting old rows, so it goes through
    // the shared writer and is capped like any other save. History follows the entry write: a failed
    // update must not prune rows for a revert that never happened.
    await runCmsPostCommitEffect({ effect: "version", run: () => recordCmsEntryVersion({
      existingEntry: currentEntry,
      snapshot: {
        title: version.title,
        content: version.content,
        fields: version.fields,
        slug: version.slug,
        seoDescription: version.seoDescription,
        status: publishState.status,
        publishedAt: updatedEntry.publishedAt,
        featuredImageId: version.featuredImageId,
      },
      createdBy: version.createdBy, // Or the current user if we had that context here
    }) });

    await runCmsPostCommitEffect({ effect: "media", run: () => syncEntryMediaRelationships({
      entryId,
      content: version.content,
      featuredImageId: version.featuredImageId,
    }) });

    let scheduleEntries = [updatedEntry];
    await runCmsPostCommitEffect({ effect: "search", run: async () => {
      scheduleEntries = await syncRevertedEntrySearch({ entry: updatedEntry, isSlugChanging });
    } });

    // A revert republishes a body, so it goes through the one pipeline every other writer uses; a
    // hand-rolled tag list here would miss the stored HTML page and the search index.
    await runCmsPostCommitEffect({ effect: "cache", run: () => invalidateEntryAndCollection({
      collectionSlug: updatedEntry.collection,
      slug: updatedEntry.slug,
      alsoPurgeSlugs: [currentEntry.slug],
      warm: updatedEntry.status === CMS_ENTRY_STATUS.PUBLISHED,
      publishStateChange: getPublishStateChange({
        statusBefore: currentEntry.status,
        statusAfter: updatedEntry.status,
      }),
    }) });

    // A restored `scheduled` status needs its publish job, and any other status must drop one.
    for (const entry of scheduleEntries) {
      await runCmsPostCommitEffect({ effect: "schedule", run: () => syncCmsPublishSchedule(entry) });
    }

    return { ...updatedEntry, scheduleCleared: publishState.scheduleCleared };
  }

  async function getEntryVersionOrThrow({
    entryId,
    versionId,
  }: {
    entryId: string;
    versionId: string;
  }): Promise<CmsEntryVersion> {
    const version = await store.findVersion({ entryId, versionId });

    if (!version) {
      throw new Error(`Version "${versionId}" not found for entry "${entryId}"`);
    }

    return version;
  }

  // A slug change moved every locale row, and the index stores the slug, so all rows re-index.
  async function syncRevertedEntrySearch({
    entry,
    isSlugChanging,
  }: {
    entry: CmsEntry;
    isSlugChanging: boolean;
  }): Promise<CmsEntry[]> {
    if (isSlugChanging) {
      return syncCmsGroupSearch({ collection: entry.collection, slug: entry.slug });
    }

    await search.syncCmsEntrySearch({
      entryId: entry.id,
      collection: entry.collection,
      slug: entry.slug,
      title: entry.title,
      seoDescription: entry.seoDescription,
      content: entry.content,
    });
    return [entry];
  }

  return { getCmsEntryVersions, getCmsEntryVersionCount, deleteCmsEntryVersion, revertCmsEntryToVersion };
}

/**
 * A scheduled restore keeps only a future date; missing or expired plans become drafts for review.
 * A published restore never keeps a future publication date.
 */
export function resolveRevertedPublishState({
  status,
  versionPublishedAt,
  currentPublishedAt,
  now,
}: {
  status: CmsEntryStatus;
  versionPublishedAt: Date | null;
  currentPublishedAt: Date | null;
  now: Date;
}): RevertedPublishState {
  if (status === CMS_ENTRY_STATUS.SCHEDULED) {
    return versionPublishedAt && versionPublishedAt > now
      ? { status, publishedAt: versionPublishedAt, scheduleCleared: false }
      : { status: CMS_ENTRY_STATUS.DRAFT, publishedAt: currentPublishedAt, scheduleCleared: true };
  }

  const restoredPublishedAt = versionPublishedAt ?? currentPublishedAt;

  if (status === CMS_ENTRY_STATUS.PUBLISHED) {
    const publishedAt = restoredPublishedAt && restoredPublishedAt <= now ? restoredPublishedAt : now;

    return { status, publishedAt, scheduleCleared: false };
  }

  return { status, publishedAt: restoredPublishedAt, scheduleCleared: false };
}

interface RevertedPublishState {
  status: CmsEntryStatus;
  publishedAt: Date | null;
  // A scheduled version had no future date, so the restore saved a draft instead.
  scheduleCleared: boolean;
}

