import { afterEach, describe, expect, test, vi } from "vitest";

import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { PUBLISH_STATE_CHANGES } from "@xsaas/saas-server/modules/cms/cache/cms-invalidation-scopes.ts";

const {
  deleteScheduledJobsMock,
  getCloudflareContextMock,
  getDBMock,
  invalidateEntryAndCollectionMock,
  scheduleJobMock,
  syncCmsEntrySearchMock,
} = vi.hoisted(() => ({
  deleteScheduledJobsMock: vi.fn(),
  getCloudflareContextMock: vi.fn(),
  getDBMock: vi.fn(),
  invalidateEntryAndCollectionMock: vi.fn(),
  scheduleJobMock: vi.fn(),
  syncCmsEntrySearchMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));

import { createTestPublishing } from "@xsaas/saas-server/composition/cms/tests/services.ts";
import type { CmsPublishingService } from "../contracts";
function publishing() { return createTestPublishing({ db: getDBMock, cache: { invalidateEntryAndCollection: invalidateEntryAndCollectionMock }, syncSearch: syncCmsEntrySearchMock, schedule: scheduleJobMock, remove: deleteScheduledJobsMock }); }
function publishCmsEntryNow(input: Parameters<CmsPublishingService["publishCmsEntryNow"]>[0]) { return publishing().publishCmsEntryNow(input); }
function syncCmsPublishSchedule(input: Parameters<CmsPublishingService["syncCmsPublishSchedule"]>[0]) { return publishing().syncCmsPublishSchedule(input); }

/** Any configured collection: the fork's own first one, so a renamed catalog still runs this. */
const COLLECTION = collectionSlugs[0];

const DRAFT_ENTRY = {
  id: "entry-1",
  collection: COLLECTION,
  slug: "hello-world",
  locale: "en",
  title: "Hello world",
  content: { type: "doc", content: [] },
  fields: { subtitle: "A subtitle" },
  seoDescription: "A short description",
  status: CMS_ENTRY_STATUS.DRAFT,
  publishedAt: null,
  updateCounter: 0,
  featuredImageId: "cms_media_1",
  createdBy: "user-1",
};

const { withCmsCachePurgeReport } = await import("@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts");

const NOW = new Date("2026-05-29T10:00:00.000Z");

function mockDatabase({
  existingEntry,
  latestVersion,
}: {
  existingEntry: unknown;
  latestVersion?: { versionNumber: number };
}) {
  // The returned row applies the written values, so a test sees what the history row copies.
  const setMock = vi.fn((values: Record<string, unknown>) => ({
    where: vi.fn(() => ({
      returning: vi.fn(async () => (
        existingEntry ? [{ ...(existingEntry as Record<string, unknown>), ...values }] : []
      )),
    })),
  }));
  const insertValuesMock = vi.fn();

  getDBMock.mockReturnValue({
    query: {
      cmsEntryTable: { findFirst: vi.fn(async () => existingEntry) },
      cmsEntryVersionTable: { findFirst: vi.fn(async () => latestVersion ?? undefined) },
    },
    select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ orderBy: vi.fn(() => ({ limit: vi.fn(async () => []) })) })) })) })),
    update: vi.fn(() => ({ set: setMock })),
    insert: vi.fn(() => ({ values: insertValuesMock })),
  });

  return { insertValuesMock, setMock };
}

describe("CMS entry publishing", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  test("schedules a publish job with a stable dedupe key", async () => {
    const queue = { send: vi.fn() };
    getCloudflareContextMock.mockResolvedValue({ env: { SCHEDULER_QUEUE: queue } });

    await syncCmsPublishSchedule({
      id: "entry-1",
      status: CMS_ENTRY_STATUS.SCHEDULED,
      publishedAt: NOW,
      updateCounter: 3,
    });

    expect(scheduleJobMock).toHaveBeenCalledWith({
      dedupeKey: "cms-entry:entry-1",
      payload: { entryId: "entry-1", planRevision: 3, scheduledAt: NOW.toISOString() },
      runAt: NOW,
    });
    expect(deleteScheduledJobsMock).not.toHaveBeenCalled();
  });

  test("deletes the publish job when the entry is not scheduled", async () => {
    getCloudflareContextMock.mockResolvedValue({ env: { SCHEDULER_QUEUE: { send: vi.fn() } } });

    await syncCmsPublishSchedule({
      id: "entry-1",
      status: CMS_ENTRY_STATUS.DRAFT,
      publishedAt: NOW,
      updateCounter: 0,
    });

    expect(deleteScheduledJobsMock).toHaveBeenCalledWith({
      dedupeKey: "cms-entry:entry-1",
    });
    expect(scheduleJobMock).not.toHaveBeenCalled();
  });

  test("writes a version row for a publish that has history already", async () => {
    const { insertValuesMock } = mockDatabase({
      existingEntry: DRAFT_ENTRY,
      latestVersion: { versionNumber: 4 },
    });

    await publishCmsEntryNow({ entryId: DRAFT_ENTRY.id, now: NOW });

    expect(insertValuesMock).toHaveBeenCalledTimes(1);
    expect(insertValuesMock).toHaveBeenCalledWith([{
      entryId: DRAFT_ENTRY.id,
      versionNumber: 5,
      title: DRAFT_ENTRY.title,
      content: DRAFT_ENTRY.content,
      fields: DRAFT_ENTRY.fields,
      slug: DRAFT_ENTRY.slug,
      seoDescription: DRAFT_ENTRY.seoDescription,
      status: CMS_ENTRY_STATUS.PUBLISHED,
      publishedAt: NOW,
      featuredImageId: DRAFT_ENTRY.featuredImageId,
      createdBy: DRAFT_ENTRY.createdBy,
    }]);
  });

  // One insert, not two: a first save that wrote only the pre-publish row would lose a version.
  test("seeds version 1 with the pre-publish state when the entry has no history", async () => {
    const { insertValuesMock } = mockDatabase({ existingEntry: DRAFT_ENTRY });

    await publishCmsEntryNow({ entryId: DRAFT_ENTRY.id, now: NOW });

    expect(insertValuesMock).toHaveBeenCalledTimes(1);
    expect(insertValuesMock).toHaveBeenCalledWith([
      expect.objectContaining({
        entryId: DRAFT_ENTRY.id,
        versionNumber: 1,
        status: DRAFT_ENTRY.status,
      }),
      expect.objectContaining({
        entryId: DRAFT_ENTRY.id,
        versionNumber: 2,
        status: CMS_ENTRY_STATUS.PUBLISHED,
      }),
    ]);
  });

  test("writes no version row when the entry is already published", async () => {
    const { insertValuesMock, setMock } = mockDatabase({
      existingEntry: {
        ...DRAFT_ENTRY,
        status: CMS_ENTRY_STATUS.PUBLISHED,
        publishedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
      latestVersion: { versionNumber: 4 },
    });

    await publishCmsEntryNow({ entryId: DRAFT_ENTRY.id, now: NOW });

    expect(insertValuesMock).not.toHaveBeenCalled();
    expect(setMock).not.toHaveBeenCalled();
    // A retry changes no publish state but still recovers an earlier failed header purge.
    expect(invalidateEntryAndCollectionMock).toHaveBeenCalledWith(
      expect.objectContaining({ publishStateChange: null, purgeSiteHeader: true }),
    );
  });

  test("stamps publishedAt only when the entry has none", async () => {
    const { setMock } = mockDatabase({ existingEntry: DRAFT_ENTRY });

    await publishCmsEntryNow({ entryId: DRAFT_ENTRY.id, now: NOW });

    expect(setMock).toHaveBeenCalledWith({
      status: CMS_ENTRY_STATUS.PUBLISHED,
      publishedAt: NOW,
    });

    vi.clearAllMocks();
    const republished = mockDatabase({
      existingEntry: { ...DRAFT_ENTRY, publishedAt: new Date("2026-01-01T00:00:00.000Z") },
    });

    await publishCmsEntryNow({ entryId: DRAFT_ENTRY.id, now: NOW });

    expect(republished.setMock).toHaveBeenCalledWith({ status: CMS_ENTRY_STATUS.PUBLISHED });
  });

  test("cancels the publish timer and runs the published-entry effects", async () => {
    mockDatabase({ existingEntry: DRAFT_ENTRY, latestVersion: { versionNumber: 1 } });

    await publishCmsEntryNow({ entryId: DRAFT_ENTRY.id, now: NOW });

    expect(deleteScheduledJobsMock).toHaveBeenCalledWith({
      dedupeKey: "cms-entry:entry-1",
    });
    expect(syncCmsEntrySearchMock).toHaveBeenCalledWith({
      entryId: DRAFT_ENTRY.id,
      collection: COLLECTION,
      slug: DRAFT_ENTRY.slug,
      title: DRAFT_ENTRY.title,
      seoDescription: DRAFT_ENTRY.seoDescription,
      content: DRAFT_ENTRY.content,
    });
    expect(invalidateEntryAndCollectionMock).toHaveBeenCalledWith({
      collectionSlug: COLLECTION,
      slug: DRAFT_ENTRY.slug,
      warm: true,
      publishStateChange: PUBLISH_STATE_CHANGES.PUBLISHED,
    });
  });

  test.each(["version", "schedule", "search", "cache"])("reports a committed publish when %s fails and still runs other effects", async (effect) => {
    const { insertValuesMock } = mockDatabase({ existingEntry: DRAFT_ENTRY });
    const failure = new Error("injected post-commit failure");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    if (effect === "version") {
      insertValuesMock.mockRejectedValueOnce(failure);
    } else if (effect === "schedule") {
      deleteScheduledJobsMock.mockRejectedValueOnce(failure);
    } else if (effect === "search") {
      syncCmsEntrySearchMock.mockRejectedValueOnce(failure);
    } else {
      invalidateEntryAndCollectionMock.mockRejectedValueOnce(failure);
    }
    try {
      const result = await withCmsCachePurgeReport(async () => ({
        entry: await publishCmsEntryNow({ entryId: DRAFT_ENTRY.id, now: NOW }),
      }));
      expect(result.entry?.status).toBe(CMS_ENTRY_STATUS.PUBLISHED);
      expect(result.cmsMutation).toMatchObject({ commit: "committed", effects: { [effect]: "failed" } });
      expect(deleteScheduledJobsMock).toHaveBeenCalled();
      expect(syncCmsEntrySearchMock).toHaveBeenCalled();
      expect(invalidateEntryAndCollectionMock).toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  test("returns null without any write when the entry does not exist", async () => {
    const { insertValuesMock, setMock } = mockDatabase({ existingEntry: undefined });

    await expect(publishCmsEntryNow({ entryId: "missing", now: NOW })).resolves.toBeNull();

    expect(setMock).not.toHaveBeenCalled();
    expect(insertValuesMock).not.toHaveBeenCalled();
    expect(deleteScheduledJobsMock).not.toHaveBeenCalled();
    expect(syncCmsEntrySearchMock).not.toHaveBeenCalled();
  });
});
