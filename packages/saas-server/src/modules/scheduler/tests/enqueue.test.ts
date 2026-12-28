import { afterEach, describe, expect, test, vi } from "vitest";

import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_CHANGES, CMS_INVALIDATION_SCOPES } from "@xsaas/saas-server/modules/cms/cache/cms-invalidation-scopes.ts";
import { CMS_REPURGE_ENTRIES_PER_MESSAGE, CMS_REPURGE_PATHNAME_MAX_LENGTH, CMS_REPURGE_PATHNAMES_PER_MESSAGE, cmsRepurgeJobPayloadSchema, SCHEDULED_JOB_TYPES } from "@xsaas/saas-server/modules/scheduler/jobs.ts";

vi.mock("server-only", () => ({}));
import { createTestScheduler } from "./fixtures";
const { queue, service: { enqueueCmsRepurge } } = createTestScheduler();
const sendBatchMock = vi.mocked(queue.sendBatch);

function sentPayloads() {
  return sendBatchMock.mock.calls.flatMap(([messages]) => Array.from(messages).map(({ body }) => body.payload));
}

describe("enqueueCmsRepurge", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  test("splits entries and pages into valid messages, with the scopes on the first one", async () => {
    const entries = Array.from({ length: CMS_REPURGE_ENTRIES_PER_MESSAGE + 1 }, (__, index) => ({
      collection: collectionSlugs[0],
      slug: `entry-${index}`,
    }));
    const knownPagePathnames = Array.from(
      { length: CMS_REPURGE_PATHNAMES_PER_MESSAGE + 1 },
      (__, index) => `/page-${index}`,
    );

    await enqueueCmsRepurge({
      entries,
      entryChange: CMS_ENTRY_CHANGES.TAGS,
      knownPagePathnames,
      navigationKeys: [],
      scopes: [CMS_INVALIDATION_SCOPES.TAG_CATALOG],
      delaySeconds: 1,
    });

    const payloads = sentPayloads().map((payload) => cmsRepurgeJobPayloadSchema.parse(payload));

    expect(payloads).toHaveLength(2);
    expect(payloads[0]?.scopes).toEqual([CMS_INVALIDATION_SCOPES.TAG_CATALOG]);
    expect(payloads.slice(1).every(({ scopes }) => scopes.length === 0)).toBe(true);
    expect(payloads.flatMap((payload) => payload.entries)).toEqual(entries);
    expect(payloads.flatMap((payload) => payload.knownPagePathnames)).toEqual(knownPagePathnames);
    // Every message with entries says what changed in them.
    for (const payload of payloads.filter(({ entries: part }) => part.length > 0)) {
      expect(payload.entryChange).toBe(CMS_ENTRY_CHANGES.TAGS);
    }
  });

  test("drops a page path too long for a message, and still sends the rest", async () => {
    await enqueueCmsRepurge({
      entries: [],
      entryChange: CMS_ENTRY_CHANGES.CONTENT,
      knownPagePathnames: [`/${"a".repeat(CMS_REPURGE_PATHNAME_MAX_LENGTH)}`, "/kept"],
      navigationKeys: [],
      scopes: [],
      delaySeconds: 1,
    });

    const payloads = sentPayloads().map((payload) => cmsRepurgeJobPayloadSchema.parse(payload));

    expect(payloads.flatMap((payload) => payload.knownPagePathnames)).toEqual(["/kept"]);
  });
});

describe("durable outbox fallback", () => {
  const fixedNow = new Date("2026-05-29T10:00:00.000Z");

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("enqueueTeamSessionsRefresh sends directly to queue on happy path without D1 write", async () => {
    const { queue, repo, service } = createTestScheduler({ now: () => fixedNow });

    await service.enqueueTeamSessionsRefresh("team-1");

    expect(queue.send).toHaveBeenCalledWith({
      type: SCHEDULED_JOB_TYPES.TEAM_SESSIONS_REFRESH,
      payload: { teamId: "team-1" },
      runAt: fixedNow.toISOString(),
    });
    expect(repo.upsert).not.toHaveBeenCalled();
  });

  test("enqueueTeamSessionsRefresh persists to durable outbox when queue.send fails", async () => {
    const { queue, repo, service } = createTestScheduler({ now: () => fixedNow });
    vi.mocked(queue.send).mockRejectedValueOnce(new Error("queue outage"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await service.enqueueTeamSessionsRefresh("team-1");

    expect(repo.upsert).toHaveBeenCalledWith({
      type: SCHEDULED_JOB_TYPES.TEAM_SESSIONS_REFRESH,
      dedupeKey: "team-sessions-refresh:team-1",
      payload: { teamId: "team-1" },
      runAt: fixedNow,
      updatedAt: fixedNow,
    });
    expect(warnSpy).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        type: SCHEDULED_JOB_TYPES.TEAM_SESSIONS_REFRESH,
        dedupeKey: "team-sessions-refresh:team-1",
      }),
    );
  });

  test("enqueueTeamSessionsRefresh rethrows when both queue.send and repo.upsert fail", async () => {
    const { queue, repo, service } = createTestScheduler({ now: () => fixedNow });
    vi.mocked(queue.send).mockRejectedValueOnce(new Error("queue outage"));
    vi.mocked(repo.upsert).mockRejectedValueOnce(new Error("d1 unavailable"));
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await expect(service.enqueueTeamSessionsRefresh("team-1")).rejects.toThrow("d1 unavailable");
  });

  test("enqueueBillingCancelSubscription sends directly to queue on happy path without D1 write", async () => {
    const { queue, repo, service } = createTestScheduler({ now: () => fixedNow });

    await service.enqueueBillingCancelSubscription({ teamId: "team-1", subscriptionId: "sub-1" });

    expect(queue.send).toHaveBeenCalledWith({
      type: SCHEDULED_JOB_TYPES.BILLING_CANCEL_SUBSCRIPTION,
      payload: { teamId: "team-1", subscriptionId: "sub-1" },
      runAt: fixedNow.toISOString(),
    });
    expect(repo.upsert).not.toHaveBeenCalled();
  });

  test("enqueueBillingCancelSubscription persists to durable outbox when queue.send fails", async () => {
    const { queue, repo, service } = createTestScheduler({ now: () => fixedNow });
    vi.mocked(queue.send).mockRejectedValueOnce(new Error("queue outage"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await service.enqueueBillingCancelSubscription({ teamId: "team-1", subscriptionId: "sub-1" });

    expect(repo.upsert).toHaveBeenCalledWith({
      type: SCHEDULED_JOB_TYPES.BILLING_CANCEL_SUBSCRIPTION,
      dedupeKey: "billing-cancel:team-1:sub-1",
      payload: { teamId: "team-1", subscriptionId: "sub-1" },
      runAt: fixedNow,
      updatedAt: fixedNow,
    });
    expect(warnSpy).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        type: SCHEDULED_JOB_TYPES.BILLING_CANCEL_SUBSCRIPTION,
        dedupeKey: "billing-cancel:team-1:sub-1",
      }),
    );
  });

  test("enqueueBillingCancelSubscription rethrows when both queue.send and repo.upsert fail", async () => {
    const { queue, repo, service } = createTestScheduler({ now: () => fixedNow });
    vi.mocked(queue.send).mockRejectedValueOnce(new Error("queue outage"));
    vi.mocked(repo.upsert).mockRejectedValueOnce(new Error("d1 unavailable"));
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await expect(service.enqueueBillingCancelSubscription({ teamId: "team-1", subscriptionId: "sub-1" }))
      .rejects.toThrow("d1 unavailable");
  });
});
