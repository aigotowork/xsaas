import type { CmsEntry, CmsEntryPatch, CmsEntryVersion } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsEntryRepo, CmsVersionRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
/** @aiPurpose Exercise version restores through native CMS ports and the real D1 rename writer. */
import { beforeEach, describe, expect, test, vi } from "vitest";

import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { CACHE_TAGS } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";
import { createCmsEntryRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { createCmsCacheService } from "../cache/cms-cache-invalidation";
import { createCmsGroupService } from "./slug-group";
import { createCmsVersionHistory } from "./version-history";
import { createCmsVersionService, resolveRevertedPublishState } from "./versions";

import type { CmsPagePurger, CmsPublishingService, CmsMediaTracker } from "../contracts";
import type { CmsSearchService } from "../search/contracts";

vi.mock("server-only", () => ({}));

const COLLECTION = collectionSlugs[0];
const ENTRY_ID = "entry_1";
const VERSION_ID = "version_2";
const CURRENT_SLUG = "old-slug";
const REVERTED_SLUG = "new-slug";
const SIBLING_ID = "entry_1_translation";
const NOW = new Date("2026-01-10T00:00:00Z");

function stubRevert({
  status,
  versionSlug = REVERTED_SLUG,
  versionPublishedAt = null,
  conflictingRows = [],
}: {
  status: CmsEntry["status"];
  versionSlug?: string;
  versionPublishedAt?: Date | null;
  conflictingRows?: Array<{ id: string }>;
}) {
  const currentEntry: CmsEntry = {
    id: ENTRY_ID, collection: COLLECTION, slug: CURRENT_SLUG, title: "Current title",
    content: {}, fields: {}, seoDescription: null, status, publishedAt: null,
    featuredImageId: null, sourceContentHashes: null, locale: DEFAULT_LOCALE,
    createdBy: "user_1", createdAt: NOW, updatedAt: NOW, updateCounter: 0,
  };
  const version: CmsEntryVersion = {
    id: VERSION_ID, entryId: ENTRY_ID, versionNumber: 2, title: "Reverted title",
    content: {}, fields: {}, slug: versionSlug, seoDescription: null, status,
    publishedAt: versionPublishedAt, featuredImageId: null, createdBy: "user_1",
    createdAt: NOW, updatedAt: NOW, updateCounter: 0,
  };
  const updatedEntry = { ...currentEntry };
  const siblingEntry: CmsEntry = {
    ...currentEntry, id: SIBLING_ID, slug: versionSlug, title: "Sibling title",
    locale: ENABLED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE) ?? DEFAULT_LOCALE,
  };
  const conflicts = conflictingRows.map(({ id }) => ({ ...currentEntry, id, slug: versionSlug }));

  // Only the SQL write chain is doubled: the real adapter still decides whether to issue one D1 batch.
  const setMock = vi.fn((patch: CmsEntryPatch) => ({
    where: vi.fn(() => ({
      returning: vi.fn(async () => {
        Object.assign(updatedEntry, patch);
        return [updatedEntry];
      }),
    })),
  }));
  const batchMock = vi.fn(async (queries: unknown[]) => [await queries[0], ...queries.slice(1).map(() => ({}))]);
  const db = vi.fn();
  db.mockReturnValue({ update: vi.fn(() => ({ set: setMock })), batch: batchMock });
  const entries: CmsEntryRepo = {
    findEntry: vi.fn<CmsEntryRepo["findEntry"]>(async (lookup) => [currentEntry, ...conflicts].find((entry) =>
      (lookup.id === undefined || entry.id === lookup.id)
      && (lookup.collection === undefined || entry.collection === lookup.collection)
      && (lookup.slug === undefined || entry.slug === lookup.slug)
      && (lookup.locale === undefined || entry.locale === lookup.locale))),
    listGroup: vi.fn<CmsEntryRepo["listGroup"]>(async ({ collection, slug }) => [updatedEntry, siblingEntry].filter((entry) => entry.collection === collection && entry.slug === slug)),
    updateEntry: createCmsEntryRepo({ db }).updateEntry,
    insertEntry: vi.fn<CmsEntryRepo["insertEntry"]>(),
    deleteEntries: vi.fn<CmsEntryRepo["deleteEntries"]>(),
    addEntryTags: vi.fn<CmsEntryRepo["addEntryTags"]>(),
    replaceEntryTags: vi.fn<CmsEntryRepo["replaceEntryTags"]>(),
    readEntryTags: vi.fn<CmsEntryRepo["readEntryTags"]>(),
    publishCompareAndSet: vi.fn<CmsEntryRepo["publishCompareAndSet"]>(),
  };
  const store: CmsVersionRepo = {
    listVersions: vi.fn(async () => [version]), countVersions: vi.fn(async () => 1),
    findVersion: vi.fn<CmsVersionRepo["findVersion"]>(async ({ entryId, versionId }) => entryId === version.entryId && versionId === version.id ? version : undefined),
    latestVersion: vi.fn(async () => version),
    deleteVersion: vi.fn<CmsVersionRepo["deleteVersion"]>(),
    restartVersionNumber: vi.fn<CmsVersionRepo["restartVersionNumber"]>(),
    appendVersions: vi.fn(async () => {}), versionFloor: vi.fn(async () => []),
    pruneBelow: vi.fn<CmsVersionRepo["pruneBelow"]>(),
  };
  // The KV sweep needs a Worker binding, and the Cache API needs a Worker runtime; both key matrices
  // are asserted elsewhere, so here we only prove the revert reaches the stored-HTML purge.
  const purgeCmsPagesMock = vi.fn<CmsPagePurger["purgeCmsPages"]>(async () => "none");
  const revalidateCacheTagMock = vi.fn(async () => {});
  const syncCmsEntrySearchMock = vi.fn<CmsSearchService["syncCmsEntrySearch"]>(async () => {});
  // The schedule writer needs the queue binding; `publishing.test.ts` covers it.
  const syncCmsPublishScheduleMock = vi.fn<CmsPublishingService["syncCmsPublishSchedule"]>(async () => {});
  const syncEntryMediaRelationshipsMock = vi.fn<CmsMediaTracker["syncEntryMediaRelationships"]>(async () => {});
  const warmCmsEntryPagesMock = vi.fn();
  const cache = createCmsCacheService({
    enabled: true,
    store: {
      getAllCmsEntryRefs: async () => [], getCmsTagGroupEntryRefs: async () => [],
      getCmsEntryRefsRenderingAuthor: async () => [], readNavigationPaths: async () => [],
      readNavigationPagePaths: async () => [], getBlogListingPostCounts: async () => [],
    },
    pages: { purgeCmsPages: purgeCmsPagesMock }, revalidateCacheTag: revalidateCacheTagMock,
    clearNavigationMemos: () => {}, purgeWorkersCacheAfterWrite: async () => "ok",
    readLiveBlogPostCount: async () => 100, readLiveDocsPageCount: async () => 100,
    warmCmsEntryPages: warmCmsEntryPagesMock,
    // The delayed purge needs the queue binding; `cms-cache-invalidation.test.ts` asserts it.
    enqueueCmsRepurge: async () => {},
  });
  const search = { syncCmsEntrySearch: syncCmsEntrySearchMock };
  const versions = createCmsVersionService({
    store, entries, assertCmsEnabled: () => {}, cache, search,
    publishing: { syncCmsPublishSchedule: syncCmsPublishScheduleMock },
    groups: createCmsGroupService({ store: entries, search }),
    history: createCmsVersionHistory({ store }),
    media: { syncEntryMediaRelationships: syncEntryMediaRelationshipsMock }, now: () => NOW,
  });
  return { versions, entries, store, batchMock, setMock, updatedEntry, siblingEntry, purgeCmsPagesMock, revalidateCacheTagMock, syncCmsEntrySearchMock, syncCmsPublishScheduleMock, syncEntryMediaRelationshipsMock, warmCmsEntryPagesMock };
}

describe("revertCmsEntryToVersion", () => {
  let fixture: ReturnType<typeof stubRevert>;

  beforeEach(() => {
    fixture = stubRevert({ status: CMS_ENTRY_STATUS.PUBLISHED });
  });

  // Before the shared pipeline, the revert built its own tag list and left the stored page behind,
  // so an anonymous visitor kept reading the reverted-away body until the edge TTL expired.
  test("purges the stored HTML of both the reverted and the previous slug", async () => {
    await fixture.versions.revertCmsEntryToVersion({ entryId: ENTRY_ID, versionId: VERSION_ID });

    expect(fixture.purgeCmsPagesMock).toHaveBeenCalledTimes(1);
    expect(fixture.purgeCmsPagesMock).toHaveBeenCalledWith(expect.objectContaining({
      entries: [
        { collection: COLLECTION, slug: REVERTED_SLUG },
        { collection: COLLECTION, slug: CURRENT_SLUG },
      ],
    }));
    expect(fixture.revalidateCacheTagMock).toHaveBeenCalledWith(
      CACHE_TAGS.cmsEntry({ collectionSlug: COLLECTION, slug: CURRENT_SLUG }),
    );
    expect(fixture.revalidateCacheTagMock).toHaveBeenCalledWith(
      CACHE_TAGS.cmsEntry({ collectionSlug: COLLECTION, slug: REVERTED_SLUG }),
    );
  });

  test("warms only the slug that still resolves", async () => {
    await fixture.versions.revertCmsEntryToVersion({ entryId: ENTRY_ID, versionId: VERSION_ID });

    expect(fixture.warmCmsEntryPagesMock).toHaveBeenCalledWith({
      entries: [{ collection: COLLECTION, slug: REVERTED_SLUG }],
    });
  });

  // The revert rewrites the searchable columns, so it owes the index the same sync `updateCmsEntry`
  // does; without it a search hit kept the reverted-away title until the next edit.
  test("re-indexes the reverted row for search", async () => {
    await fixture.versions.revertCmsEntryToVersion({ entryId: ENTRY_ID, versionId: VERSION_ID });

    expect(fixture.syncCmsEntrySearchMock).toHaveBeenCalledWith({
      entryId: ENTRY_ID,
      collection: COLLECTION,
      slug: REVERTED_SLUG,
      title: "Reverted title",
      seoDescription: null,
      content: {},
    });
  });

  // The index stores the slug, so a sibling left on the old slug would link to a dead page.
  test("a slug change re-indexes every locale row of the entry", async () => {
    await fixture.versions.revertCmsEntryToVersion({ entryId: ENTRY_ID, versionId: VERSION_ID });

    expect(fixture.syncCmsEntrySearchMock).toHaveBeenCalledWith(
      expect.objectContaining({ entryId: SIBLING_ID, slug: REVERTED_SLUG }),
    );
  });

  // Before the fix, only the restored row moved, so its locale siblings split off on the old slug.
  test("a slug change moves the row and its locale siblings in one batch", async () => {
    fixture = stubRevert({ status: CMS_ENTRY_STATUS.PUBLISHED });
    const { batchMock, setMock } = fixture;

    await fixture.versions.revertCmsEntryToVersion({ entryId: ENTRY_ID, versionId: VERSION_ID });

    expect(batchMock).toHaveBeenCalledTimes(1);
    expect(batchMock.mock.calls[0]?.[0]).toHaveLength(2);
    expect(setMock).toHaveBeenCalledWith({ slug: REVERTED_SLUG });
    expect(fixture.entries.listGroup).toHaveBeenCalledWith({ collection: COLLECTION, slug: REVERTED_SLUG });
  });

  test("a group search failure still schedules every renamed sibling and invalidates", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    fixture.syncCmsEntrySearchMock.mockRejectedValueOnce(new Error("FTS unavailable"));
    try {
      await fixture.versions.revertCmsEntryToVersion({ entryId: ENTRY_ID, versionId: VERSION_ID });
      expect(fixture.syncCmsPublishScheduleMock).toHaveBeenCalledWith(expect.objectContaining({ id: ENTRY_ID }));
      expect(fixture.syncCmsPublishScheduleMock).toHaveBeenCalledWith(expect.objectContaining({ id: SIBLING_ID }));
      expect(fixture.purgeCmsPagesMock).toHaveBeenCalledOnce();
    } finally {
      consoleError.mockRestore();
    }
  });

  test("a revert that keeps the slug sends no group rename", async () => {
    fixture = stubRevert({
      status: CMS_ENTRY_STATUS.PUBLISHED,
      versionSlug: CURRENT_SLUG,
    });

    await fixture.versions.revertCmsEntryToVersion({ entryId: ENTRY_ID, versionId: VERSION_ID });

    expect(fixture.batchMock).not.toHaveBeenCalled();
    expect(fixture.setMock).toHaveBeenCalledTimes(1);
  });

  test("refuses a slug that another entry holds, before any write", async () => {
    fixture = stubRevert({
      status: CMS_ENTRY_STATUS.PUBLISHED,
      conflictingRows: [{ id: "entry_other" }],
    });

    await expect(
      fixture.versions.revertCmsEntryToVersion({ entryId: ENTRY_ID, versionId: VERSION_ID }),
    ).rejects.toThrow(REVERTED_SLUG);
    expect(fixture.batchMock).not.toHaveBeenCalled();
    expect(fixture.setMock).not.toHaveBeenCalled();
    expect(fixture.entries.findEntry).toHaveBeenCalledWith({ collection: COLLECTION, slug: REVERTED_SLUG });
    expect(fixture.store.appendVersions).not.toHaveBeenCalled();
    expect(fixture.syncCmsEntrySearchMock).not.toHaveBeenCalled();
    expect(fixture.purgeCmsPagesMock).not.toHaveBeenCalled();
  });

  // Before the fix, a restored `scheduled` status had no publish job, so it never went live.
  test("syncs the publish schedule with the restored row", async () => {
    fixture = stubRevert({
      status: CMS_ENTRY_STATUS.SCHEDULED,
      versionPublishedAt: new Date("2099-02-01T00:00:00Z"),
    });

    const restored = await fixture.versions.revertCmsEntryToVersion({ entryId: ENTRY_ID, versionId: VERSION_ID });

    expect(fixture.syncCmsPublishScheduleMock).toHaveBeenCalledWith(fixture.updatedEntry);
    expect(restored.scheduleCleared).toBe(false);
  });

  // A version row from before history kept dates: a guessed date could publish at once.
  test("a scheduled version with no date restores a draft and says so", async () => {
    fixture = stubRevert({ status: CMS_ENTRY_STATUS.SCHEDULED });
    const { setMock } = fixture;

    const restored = await fixture.versions.revertCmsEntryToVersion({ entryId: ENTRY_ID, versionId: VERSION_ID });

    expect(setMock).toHaveBeenCalledWith(expect.objectContaining({ status: CMS_ENTRY_STATUS.DRAFT }));
    expect(restored.scheduleCleared).toBe(true);
  });

  test("syncs search before the cache invalidation", async () => {
    await fixture.versions.revertCmsEntryToVersion({ entryId: ENTRY_ID, versionId: VERSION_ID });

    expect(fixture.syncCmsEntrySearchMock.mock.invocationCallOrder[0]).toBeLessThan(
      fixture.purgeCmsPagesMock.mock.invocationCallOrder[0],
    );
  });

  // A revert to a draft snapshot unpublishes the page, so a warm would fetch a 404.
  test("a revert to a draft version purges but never warms", async () => {
    fixture = stubRevert({ status: CMS_ENTRY_STATUS.DRAFT });

    await fixture.versions.revertCmsEntryToVersion({ entryId: ENTRY_ID, versionId: VERSION_ID });

    expect(fixture.purgeCmsPagesMock).toHaveBeenCalledTimes(1);
    expect(fixture.warmCmsEntryPagesMock).not.toHaveBeenCalled();
  });
});

describe("resolveRevertedPublishState", () => {
  const now = new Date("2026-01-10T00:00:00Z");
  const pastDate = new Date("2026-01-01T00:00:00Z");
  const futureDate = new Date("2026-02-01T00:00:00Z");

  // Before the fix, the current past date stayed, so the restored schedule published at once.
  test("a scheduled restore takes the version date over the current one", () => {
    expect(resolveRevertedPublishState({
      status: CMS_ENTRY_STATUS.SCHEDULED,
      versionPublishedAt: futureDate,
      currentPublishedAt: pastDate,
      now,
    })).toEqual({ status: CMS_ENTRY_STATUS.SCHEDULED, publishedAt: futureDate, scheduleCleared: false });
  });

  // The current date or `now` would publish at once, so the admin sets the schedule again.
  test("a scheduled restore with no version date becomes a draft and flags it", () => {
    for (const currentPublishedAt of [pastDate, futureDate, null]) {
      expect(resolveRevertedPublishState({
        status: CMS_ENTRY_STATUS.SCHEDULED,
        versionPublishedAt: null,
        currentPublishedAt,
        now,
      })).toEqual({ status: CMS_ENTRY_STATUS.DRAFT, publishedAt: currentPublishedAt, scheduleCleared: true });
    }
  });

  test("an expired scheduled restore becomes a draft for review", () => {
    expect(resolveRevertedPublishState({
      status: CMS_ENTRY_STATUS.SCHEDULED,
      versionPublishedAt: pastDate,
      currentPublishedAt: null,
      now,
    })).toEqual({ status: CMS_ENTRY_STATUS.DRAFT, publishedAt: null, scheduleCleared: true });
  });

  test("a published restore keeps a past date, and gets now when it has none", () => {
    expect(resolveRevertedPublishState({
      status: CMS_ENTRY_STATUS.PUBLISHED,
      versionPublishedAt: null,
      currentPublishedAt: pastDate,
      now,
    })).toEqual({ status: CMS_ENTRY_STATUS.PUBLISHED, publishedAt: pastDate, scheduleCleared: false });
    expect(resolveRevertedPublishState({
      status: CMS_ENTRY_STATUS.PUBLISHED,
      versionPublishedAt: null,
      currentPublishedAt: null,
      now,
    })).toEqual({ status: CMS_ENTRY_STATUS.PUBLISHED, publishedAt: now, scheduleCleared: false });
  });

  // The current row can be scheduled for later; a live page must not show that future date.
  test("a published restore never takes a future date", () => {
    expect(resolveRevertedPublishState({
      status: CMS_ENTRY_STATUS.PUBLISHED,
      versionPublishedAt: null,
      currentPublishedAt: futureDate,
      now,
    }).publishedAt).toEqual(now);
  });

  test("a draft or archived restore keeps whatever date there is, or none", () => {
    for (const status of [CMS_ENTRY_STATUS.DRAFT, CMS_ENTRY_STATUS.ARCHIVED]) {
      expect(resolveRevertedPublishState({
        status,
        versionPublishedAt: null,
        currentPublishedAt: pastDate,
        now,
      })).toEqual({ status, publishedAt: pastDate, scheduleCleared: false });
      expect(resolveRevertedPublishState({
        status,
        versionPublishedAt: null,
        currentPublishedAt: null,
        now,
      })).toEqual({ status, publishedAt: null, scheduleCleared: false });
    }
  });
});
