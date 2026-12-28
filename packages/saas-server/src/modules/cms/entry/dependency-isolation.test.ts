import type { CmsEntry } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsEntryRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { expect, test, vi } from "vitest";
import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";

import { createCmsPublishingService } from "./publishing";
import { createCmsScheduledPublisher } from "../publishing/cms-scheduled-publishing";
import { withCmsCachePurgeReport } from "../cache/cms-cache-purge-report";
import { CMS_CACHE_PURGE_OK } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";

vi.mock("server-only", () => ({}));
const NOW = new Date("2026-01-01T00:00:00.000Z");

test("independent publishing instances own their rows, clocks and post-commit effects", async () => {
  const first = fixture({ title: "first" });
  const second = fixture({ title: "second" });
  await first.publishing.publishCmsEntryNow({ entryId: "entry" });
  expect(first.read()?.status).toBe(CMS_ENTRY_STATUS.PUBLISHED);
  expect(second.read()?.status).toBe(CMS_ENTRY_STATUS.DRAFT);
  expect(first.effects).toEqual(["history", "schedule", "search", "cache"]);
  expect(second.effects).toEqual([]);
  await second.publishing.publishCmsEntryNow({ entryId: "entry" });
  expect(second.read()?.title).toBe("second");
  expect(first.read()?.title).toBe("first");
});

test("a lost conditional publish runs no post-commit effect", async () => {
  const instance = fixture({ title: "race" });
  instance.store.publishCompareAndSet = vi.fn(async () => null);
  expect(await instance.publishing.publishCmsEntryNow({ entryId: "entry" })).toBeNull();
  expect(instance.effects).toEqual([]);
});

test("a committed search failure still purges and retry reconciles without another revision or history", async () => {
  const instance = fixture({ title: "retry" });
  const failure = new Error("FTS unavailable");
  instance.search.syncCmsEntrySearch.mockRejectedValueOnce(failure);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const outcome = await withCmsCachePurgeReport(async () => ({ entry: await instance.publishing.publishCmsEntryNow({ entryId: "entry" }) }));
    expect(outcome.cmsMutation).toMatchObject({ commit: "committed", effects: { search: "failed", cache: "ok" } });
    expect(instance.effects).toContain("cache");
    const revision = instance.read()?.updateCounter;
    await instance.publishing.publishCmsEntryNow({ entryId: "entry" });
    expect(instance.read()?.updateCounter).toBe(revision);
    expect(instance.effects.filter((effect) => effect === "history")).toHaveLength(1);
  } finally {
    log.mockRestore();
  }
});

test("scheduled effect failure retries the same token without repeating its durable write", async () => {
  const instance = fixture({ title: "scheduled", status: CMS_ENTRY_STATUS.SCHEDULED });
  const token = { entryId: "entry", planRevision: 0, scheduledAt: NOW.toISOString() };
  const publisher = createCmsScheduledPublisher({ enabled: true, store: instance.store, publishing: instance.publishing, now: () => NOW });
  instance.search.syncCmsEntrySearch.mockRejectedValueOnce(new Error("FTS unavailable"));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await expect(publisher.publishScheduledCmsEntryIfDue(token)).rejects.toThrow("effects need retry");
    expect(instance.read()?.updateCounter).toBe(1);
    await expect(publisher.publishScheduledCmsEntryIfDue(token)).resolves.toMatchObject({ status: CMS_ENTRY_STATUS.PUBLISHED, updateCounter: 1 });
    expect(instance.effects.filter((effect) => effect === "cache")).toHaveLength(2);
  } finally {
    log.mockRestore();
  }
});

function fixture({ title, status = CMS_ENTRY_STATUS.DRAFT }: { title: string; status?: CmsEntry["status"] }) {
  let row: CmsEntry | undefined = {
    id: "entry", collection: collectionSlugs[0], slug: "entry", title, locale: DEFAULT_LOCALE,
    content: { type: "doc", content: [] }, fields: {}, seoDescription: null, featuredImageId: null,
    sourceContentHashes: null, status, publishedAt: status === CMS_ENTRY_STATUS.SCHEDULED ? NOW : null,
    createdBy: "author", createdAt: NOW, updatedAt: NOW, updateCounter: 0,
  };
  const effects: string[] = [];
  const store: CmsEntryRepo = {
    findEntry: async () => row,
    listGroup: async () => row ? [row] : [],
    insertEntry: vi.fn(), updateEntry: vi.fn(), deleteEntries: vi.fn(),
    addEntryTags: vi.fn(), replaceEntryTags: vi.fn(), readEntryTags: vi.fn(),
    async publishCompareAndSet({ entry, publishedAt }) {
      if (!row || row.updateCounter !== entry.updateCounter || row.status !== entry.status) {
        return null;
      }
      row = { ...row, status: CMS_ENTRY_STATUS.PUBLISHED, publishedAt: publishedAt ?? row.publishedAt, updateCounter: (row.updateCounter ?? 0) + 1 };
      return row;
    },
  };
  const search = { syncCmsEntrySearch: vi.fn(async () => { effects.push("search"); }) };
  const publishing = createCmsPublishingService({
    store, assertCmsEnabled: () => {}, now: () => NOW, search,
    history: { recordCmsEntryVersion: async () => { effects.push("history"); }, pruneCmsEntryVersions: async () => {} },
    schedule: { schedule: async () => {}, remove: async () => { effects.push("schedule"); } },
    cache: { invalidateEntryAndCollection: async () => { effects.push("cache"); return CMS_CACHE_PURGE_OK; } },
  });
  return { publishing, store, search, effects, read: () => row };
}
