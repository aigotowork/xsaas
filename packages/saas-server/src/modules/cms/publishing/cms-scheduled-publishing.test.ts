import type { CmsEntry } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { afterEach, describe, expect, test, vi } from "vitest";

import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { PUBLISH_STATE_CHANGES } from "@xsaas/saas-server/modules/cms/cache/cms-invalidation-scopes.ts";

const { cmsCapability, getDBMock, invalidateEntryAndCollectionMock, syncCmsEntrySearchMock } = vi.hoisted(() => ({
  cmsCapability: { CMS_ENABLED: true },
  getDBMock: vi.fn(),
  invalidateEntryAndCollectionMock: vi.fn(),
  syncCmsEntrySearchMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/config/cms.ts", () => cmsCapability);

const { createCmsScheduledPublisher, selectCmsScheduledPublish } = await import("./cms-scheduled-publishing");
import { createTestPublishing } from "@xsaas/saas-server/composition/cms/tests/services.ts";
import { createCmsEntryRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import type { CmsScheduledPublisher } from "../contracts";
function publishScheduledCmsEntryIfDue(input: Parameters<CmsScheduledPublisher["publishScheduledCmsEntryIfDue"]>[0]) {
  const publishing = createTestPublishing({ db: getDBMock, cache: { invalidateEntryAndCollection: invalidateEntryAndCollectionMock }, syncSearch: syncCmsEntrySearchMock, schedule: async () => {}, remove: async () => {} });
  return createCmsScheduledPublisher({ enabled: cmsCapability.CMS_ENABLED, store: createCmsEntryRepo({ db: getDBMock }), publishing, now: () => new Date() }).publishScheduledCmsEntryIfDue(input);
}
const NOW = new Date("2026-05-29T10:00:00.000Z");
const TOKEN = { planRevision: 4, scheduledAt: NOW.toISOString() };
const ENTRY = {
  id: "entry-1",
  collection: collectionSlugs[0],
  slug: "hello-world",
  title: "Hello world",
  seoDescription: null,
  content: { type: "doc", content: [] },
  publishedAt: NOW,
  status: CMS_ENTRY_STATUS.SCHEDULED,
  updateCounter: TOKEN.planRevision,
};

function stubDatabase(entry: Omit<typeof ENTRY, "status"> & Pick<CmsEntry, "status"> = ENTRY) {
  const published = { ...entry, status: CMS_ENTRY_STATUS.PUBLISHED, updateCounter: entry.updateCounter + 1 };
  const returning = vi.fn(async () => [published]);
  const set = vi.fn(() => ({ where: vi.fn(() => ({ returning })) }));
  const update = vi.fn(() => ({ set }));
  getDBMock.mockReturnValue({
    query: { cmsEntryTable: { findFirst: vi.fn(async () => entry) } },
    update,
  });
  return { published, update, returning };
}

describe("CMS scheduled publishing", () => {
  afterEach(() => {
    vi.resetAllMocks();
    cmsCapability.CMS_ENABLED = true;
  });

  test("disabling CMS skips before reading D1", async () => {
    cmsCapability.CMS_ENABLED = false;
    await expect(publishScheduledCmsEntryIfDue({ entryId: ENTRY.id, ...TOKEN, now: NOW })).resolves.toBeNull();
    expect(getDBMock).not.toHaveBeenCalled();
  });

  test("publishes the matching due plan and runs search and invalidation", async () => {
    const { published } = stubDatabase();
    await expect(publishScheduledCmsEntryIfDue({ entryId: ENTRY.id, ...TOKEN, now: NOW })).resolves.toEqual(published);
    expect(syncCmsEntrySearchMock).toHaveBeenCalledWith(expect.objectContaining({ entryId: ENTRY.id }));
    expect(invalidateEntryAndCollectionMock).toHaveBeenCalledWith({
      collectionSlug: ENTRY.collection,
      slug: ENTRY.slug,
      warm: true,
      publishStateChange: PUBLISH_STATE_CHANGES.PUBLISHED,
    });
  });

  test("rejects changed and untokened plans without writing", async () => {
    const { update } = stubDatabase();
    for (const token of [{}, { ...TOKEN, planRevision: 3 }, { ...TOKEN, scheduledAt: new Date(0).toISOString() }]) {
      await expect(publishScheduledCmsEntryIfDue({ entryId: ENTRY.id, ...token, now: NOW })).resolves.toBeNull();
    }
    expect(update).not.toHaveBeenCalled();
    expect(syncCmsEntrySearchMock).not.toHaveBeenCalled();
  });

  test("a concurrent plan change losing the conditional write runs no effects", async () => {
    const { returning } = stubDatabase();
    returning.mockResolvedValue([]);
    await expect(publishScheduledCmsEntryIfDue({ entryId: ENTRY.id, ...TOKEN, now: NOW })).resolves.toBeNull();
    expect(syncCmsEntrySearchMock).not.toHaveBeenCalled();
  });

  test("search failure still invalidates, and a duplicate reconciles without another write", async () => {
    const { published } = stubDatabase();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      syncCmsEntrySearchMock.mockRejectedValueOnce(new Error("FTS unavailable"));
      await expect(publishScheduledCmsEntryIfDue({ entryId: ENTRY.id, ...TOKEN, now: NOW })).rejects.toThrow("committed");
      expect(invalidateEntryAndCollectionMock).toHaveBeenCalledOnce();
      const { update } = stubDatabase(published);
      await expect(publishScheduledCmsEntryIfDue({ entryId: ENTRY.id, ...TOKEN, now: NOW })).resolves.toEqual(published);
      expect(update).not.toHaveBeenCalled();
      expect(invalidateEntryAndCollectionMock).toHaveBeenCalledTimes(2);
      expect(invalidateEntryAndCollectionMock).toHaveBeenLastCalledWith(expect.objectContaining({ purgeSiteHeader: true }));
    } finally {
      consoleError.mockRestore();
    }
  });
});

describe("CMS schedule decisions", () => {
  test("catches up matching overdue plans without build identity", () => {
    expect(selectCmsScheduledPublish({ entry: ENTRY, ...TOKEN, now: new Date(NOW.getTime() + 86400000) })).toBe("publish");
  });

  test.each([
    { status: CMS_ENTRY_STATUS.DRAFT, updateCounter: 4 },
    { status: CMS_ENTRY_STATUS.ARCHIVED, updateCounter: 4 },
    { status: CMS_ENTRY_STATUS.SCHEDULED, updateCounter: 5 },
    { status: CMS_ENTRY_STATUS.PUBLISHED, updateCounter: 6 },
  ])("skips obsolete $status revision $updateCounter", (changes) => {
    expect(selectCmsScheduledPublish({ entry: { ...ENTRY, ...changes }, ...TOKEN, now: NOW })).toBe("skip");
  });

  test("never publishes before the saved date", () => {
    expect(selectCmsScheduledPublish({ entry: ENTRY, ...TOKEN, now: new Date(NOW.getTime() - 1) })).toBe("skip");
  });
});
