/// <reference types="@cloudflare/vitest-plugin/types" />

import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createApplicationHttpCmsService } from "@xsaas/saas-server/composition/cms/index.ts";

import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { cmsEntryTable, scheduledJobTable, userTable } from "@xsaas/app/db/schema.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { withCmsCachePurgeReport } from "@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts";

import { getSearchableCollections, isCollectionSearchEnabled } from "@xsaas/saas-server/modules/cms/search/index.ts";


import { SCHEDULED_JOB_TYPES } from "@xsaas/saas-server/modules/scheduler/jobs.ts";

// Native service/task fixtures have no Action request; path completion must not enter this graph.
vi.mock("@xsaas/saas-vinext/actions/application-cms.ts", () => {
  throw new Error("Native CMS lifecycle must not load framework Action assembly.");
});

const cms = createApplicationHttpCmsService();
const { updateCmsEntry } = cms.entries;
const cmsSearch = cms.search;
const { deleteCmsPublishSchedule, publishCmsEntryNow, publishScheduledCmsEntryIfDue } = cms.publishing;

const db = getDB();
const COLLECTION = getSearchableCollections()[0] ?? collectionSlugs[0];
const CONTENT = { type: "doc", content: [] };
let authorId: string;

async function seedEntry(status: typeof CMS_ENTRY_STATUS.DRAFT | typeof CMS_ENTRY_STATUS.SCHEDULED) {
  const [entry] = await db.insert(cmsEntryTable).values({
    collection: COLLECTION,
    slug: `cms-lifecycle-${crypto.randomUUID()}`,
    locale: DEFAULT_LOCALE,
    title: "Lifecycle fixture",
    content: CONTENT,
    fields: {},
    seoDescription: "CMS lifecycle integration fixture",
    status,
    publishedAt: status === CMS_ENTRY_STATUS.SCHEDULED ? new Date(Math.floor(Date.now() / 1000) * 1000 - 2000) : null,
    createdBy: authorId,
  }).returning();
  return entry;
}

describe.skipIf(!CMS_ENABLED)("CMS lifecycle with real D1 and KV", () => {
  beforeEach(async () => {
    vi.spyOn(env.SCHEDULER_QUEUE, "send").mockResolvedValue(undefined as never);
    vi.spyOn(env.SCHEDULER_QUEUE, "sendBatch").mockResolvedValue(undefined as never);
    const [author] = await db.insert(userTable).values({ email: `cms-lifecycle-${crypto.randomUUID()}@example.com` }).returning();
    authorId = author.id;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    const entries = await db.query.cmsEntryTable.findMany({ where: { createdBy: authorId } });
    for (const entry of entries) {
      await deleteCmsPublishSchedule(entry.id);
      await env.D1_DB.prepare("DELETE FROM cms_entry_search WHERE entryId = ?").bind(entry.id).run();
    }
    await db.delete(cmsEntryTable).where(eq(cmsEntryTable.createdBy, authorId));
    await db.delete(userTable).where(eq(userTable.id, authorId));
  });

  test("search failure preserves the committed publish and cache attempt; retry does not advance revision or history", async () => {
    const entry = await seedEntry(CMS_ENTRY_STATUS.DRAFT);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const search = vi.spyOn(cmsSearch, "syncCmsEntrySearch").mockRejectedValueOnce(new Error("injected FTS failure"));
    const result = await withCmsCachePurgeReport(async () => ({ entry: await publishCmsEntryNow({ entryId: entry.id }) }));
    expect(result.cmsMutation).toMatchObject({ commit: "committed", effects: { search: "failed", kvTags: "ok" } });
    const committed = await db.query.cmsEntryTable.findFirst({ where: { id: entry.id } });
    expect(committed?.status).toBe(CMS_ENTRY_STATUS.PUBLISHED);
    const history = await db.query.cmsEntryVersionTable.findMany({ where: { entryId: entry.id } });
    search.mockRestore();
    consoleError.mockRestore();

    await publishCmsEntryNow({ entryId: entry.id });
    const retried = await db.query.cmsEntryTable.findFirst({ where: { id: entry.id } });
    expect(retried?.updateCounter).toBe(committed?.updateCounter);
    expect(await db.query.cmsEntryVersionTable.findMany({ where: { entryId: entry.id } })).toHaveLength(history.length);
    const indexed = await env.D1_DB.prepare("SELECT count(*) AS count FROM cms_entry_search WHERE entryId = ?")
      .bind(entry.id).first<{ count: number }>();
    expect(indexed?.count).toBe(isCollectionSearchEnabled(COLLECTION) ? 1 : 0);
  });

  test("an unpublish update with failed search still commits and invalidates public caches", async () => {
    const entry = await seedEntry(CMS_ENTRY_STATUS.DRAFT);
    await publishCmsEntryNow({ entryId: entry.id });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(cmsSearch, "syncCmsEntrySearch").mockRejectedValueOnce(new Error("injected update search failure"));
    const result = await withCmsCachePurgeReport(async () => ({
      entry: await updateCmsEntry({ id: entry.id, status: CMS_ENTRY_STATUS.ARCHIVED }),
    }));
    expect(result.cmsMutation).toMatchObject({ commit: "committed", effects: { search: "failed", kvTags: "ok", delayedRepurge: "scheduled" } });
    expect((await db.query.cmsEntryTable.findFirst({ where: { id: entry.id } }))?.status).toBe(CMS_ENTRY_STATUS.ARCHIVED);
  });

  test("same-date rescheduling rejects the old revision and duplicate delivery never advances the content twice", async () => {
    const entry = await seedEntry(CMS_ENTRY_STATUS.SCHEDULED);
    if (!entry.publishedAt) {
      throw new Error("Scheduled fixture needs a publication date");
    }
    const scheduledAt = entry.publishedAt.toISOString();
    const oldRevision = entry.updateCounter ?? 0;
    const [rescheduled] = await db.update(cmsEntryTable).set({ title: "Revised plan" })
      .where(eq(cmsEntryTable.id, entry.id)).returning();
    await expect(publishScheduledCmsEntryIfDue({ entryId: entry.id, scheduledAt, planRevision: oldRevision })).resolves.toBeNull();
    const token = { entryId: entry.id, scheduledAt, planRevision: rescheduled.updateCounter ?? 0 };
    const published = await publishScheduledCmsEntryIfDue(token);
    expect(published?.status).toBe(CMS_ENTRY_STATUS.PUBLISHED);
    await publishScheduledCmsEntryIfDue(token);
    const duplicate = await db.query.cmsEntryTable.findFirst({ where: { id: entry.id } });
    expect(duplicate?.updateCounter).toBe(published?.updateCounter);
    expect(await db.query.cmsEntryVersionTable.findMany({ where: { entryId: entry.id } })).toHaveLength(0);
  });

  test.each([CMS_ENTRY_STATUS.DRAFT, CMS_ENTRY_STATUS.ARCHIVED])("cancels a future schedule to %s, removes its job and can save again after reload", async (status) => {
    const entry = await seedEntry(CMS_ENTRY_STATUS.DRAFT);
    const publishedAt = new Date(Math.floor(Date.now() / 1000) * 1000 + 7 * 86_400_000);
    await updateCmsEntry({ id: entry.id, status: CMS_ENTRY_STATUS.SCHEDULED, publishedAt });
    const jobsBefore = await db.select({ payload: scheduledJobTable.payload }).from(scheduledJobTable)
      .where(eq(scheduledJobTable.type, SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY));
    expect(jobsBefore.map((job) => job.payload)).toContainEqual(expect.objectContaining({ entryId: entry.id }));

    await updateCmsEntry({ id: entry.id, status });
    const reloaded = await db.query.cmsEntryTable.findFirst({ where: { id: entry.id } });
    expect(reloaded).toMatchObject({ status, publishedAt: null });
    const jobsAfter = await db.select({ payload: scheduledJobTable.payload }).from(scheduledJobTable)
      .where(eq(scheduledJobTable.type, SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY));
    expect(jobsAfter.map((job) => job.payload)).not.toContainEqual(expect.objectContaining({ entryId: entry.id }));

    const title = "Saved after cancelling an unpublished plan";
    await expect(updateCmsEntry({ id: entry.id, status, title, publishedAt: reloaded?.publishedAt ?? undefined }))
      .resolves.toMatchObject({ status, title, publishedAt: null });
  });

  test("a title-only PATCH preserves a future schedule and the rescheduled revision", async () => {
    const entry = await seedEntry(CMS_ENTRY_STATUS.DRAFT);
    const publishedAt = new Date(Math.floor(Date.now() / 1000) * 1000 + 7 * 86_400_000);
    await updateCmsEntry({ id: entry.id, status: CMS_ENTRY_STATUS.SCHEDULED, publishedAt });
    const updated = await updateCmsEntry({ id: entry.id, title: "Title only, plan unchanged" });
    expect(updated).toMatchObject({ status: CMS_ENTRY_STATUS.SCHEDULED, publishedAt });
    const jobs = await db.select({ payload: scheduledJobTable.payload }).from(scheduledJobTable)
      .where(eq(scheduledJobTable.type, SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY));
    expect(jobs.map((job) => job.payload)).toContainEqual(expect.objectContaining({ entryId: entry.id, planRevision: updated?.updateCounter }));
  });

  test("moving a previously published entry to draft preserves its historical date", async () => {
    const entry = await seedEntry(CMS_ENTRY_STATUS.DRAFT);
    await publishCmsEntryNow({ entryId: entry.id });
    const published = await db.query.cmsEntryTable.findFirst({ where: { id: entry.id } });
    expect(published?.publishedAt).toBeInstanceOf(Date);
    const withdrawn = await updateCmsEntry({ id: entry.id, status: CMS_ENTRY_STATUS.DRAFT });
    expect(withdrawn).toMatchObject({ status: CMS_ENTRY_STATUS.DRAFT, publishedAt: published?.publishedAt });
  });

  test("publishing an existing draft without a date persists its first publication time", async () => {
    const entry = await seedEntry(CMS_ENTRY_STATUS.DRAFT);
    expect(entry.publishedAt).toBeNull();
    const published = await updateCmsEntry({ id: entry.id, status: CMS_ENTRY_STATUS.PUBLISHED });
    if (!published?.publishedAt) {
      throw new Error("First publication must supply its date");
    }
    const reloaded = await db.query.cmsEntryTable.findFirst({ where: { id: entry.id } });
    expect(reloaded).toMatchObject({ status: CMS_ENTRY_STATUS.PUBLISHED });
    expect(reloaded?.publishedAt?.getTime()).toBe(Math.floor(published.publishedAt.getTime() / 1000) * 1000);
    const jobs = await db.select({ payload: scheduledJobTable.payload }).from(scheduledJobTable)
      .where(eq(scheduledJobTable.type, SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY));
    expect(jobs.map((job) => job.payload)).not.toContainEqual(expect.objectContaining({ entryId: entry.id }));
  });

  test("scheduling an existing draft without a date refuses before writing any plan", async () => {
    const entry = await seedEntry(CMS_ENTRY_STATUS.DRAFT);
    await expect(updateCmsEntry({ id: entry.id, status: CMS_ENTRY_STATUS.SCHEDULED })).rejects.toThrow();
    const reloaded = await db.query.cmsEntryTable.findFirst({ where: { id: entry.id } });
    expect(reloaded).toMatchObject({ status: CMS_ENTRY_STATUS.DRAFT, publishedAt: null, updateCounter: entry.updateCounter });
    expect(await db.query.cmsEntryVersionTable.findMany({ where: { entryId: entry.id } })).toHaveLength(0);
    const jobs = await db.select({ payload: scheduledJobTable.payload }).from(scheduledJobTable)
      .where(eq(scheduledJobTable.type, SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY));
    expect(jobs.map((job) => job.payload)).not.toContainEqual(expect.objectContaining({ entryId: entry.id }));
  });

  test("a title-only PATCH of a legacy published row does not invent a missing date", async () => {
    const entry = await seedEntry(CMS_ENTRY_STATUS.DRAFT);
    await db.update(cmsEntryTable).set({ status: CMS_ENTRY_STATUS.PUBLISHED, publishedAt: null })
      .where(eq(cmsEntryTable.id, entry.id));
    const title = "Legacy published title-only update";
    await updateCmsEntry({ id: entry.id, title });
    const reloaded = await db.query.cmsEntryTable.findFirst({ where: { id: entry.id } });
    expect(reloaded).toMatchObject({ status: CMS_ENTRY_STATUS.PUBLISHED, publishedAt: null, title });
  });
});
