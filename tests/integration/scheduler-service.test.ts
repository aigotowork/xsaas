/// <reference types="@cloudflare/vitest-plugin/types" />

import { expect, test, vi } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createSchedulerService, SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS } from "@xsaas/saas-server/modules/scheduler/index.ts";
import { createSchedulerRepo } from "@xsaas/saas-server/modules/scheduler/repository/index.ts";
import { SCHEDULED_JOB_TYPES } from "@xsaas/saas-server/modules/scheduler/jobs.ts";

const NOW = new Date("2026-06-01T00:00:00.000Z");

function createFixture() {
  const db = getDB();
  const queue = { send: vi.fn(async () => undefined), sendBatch: vi.fn(async () => undefined) };
  const service = createSchedulerService({ repo: createSchedulerRepo({ db }), queue,
    now: () => NOW, createDedupeKey: () => crypto.randomUUID() });
  return { db, queue, service };
}

test("a durable future job is sent before its duplicate leaves real D1", async () => {
  const { db, queue, service } = createFixture();
  const dedupeKey = crypto.randomUUID();
  const input = { type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY, dedupeKey, payload: { entryId: "fixture-entry" } };
  const future = new Date(NOW.getTime() + (SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS + 1) * 1000);
  await expect(service.scheduleJob({ ...input, runAt: future })).resolves.toBe("persisted");
  const pending = await db.query.scheduledJobTable.findFirst({ where: { dedupeKey } });
  expect(pending).toMatchObject({ type: input.type, payload: input.payload, runAt: future });

  queue.send.mockImplementationOnce(async () => {
    expect(await db.query.scheduledJobTable.findFirst({ where: { dedupeKey } })).toBeDefined();
  });
  await expect(service.scheduleJob({ ...input, runAt: NOW })).resolves.toBe("queued");
  expect(queue.send).toHaveBeenCalledOnce();
  expect(await db.query.scheduledJobTable.findFirst({ where: { dedupeKey } })).toBeUndefined();
});

test("a failed delivery retains its D1 row and the retry preserves the original run time", async () => {
  const { db, queue, service } = createFixture();
  const dedupeKey = crypto.randomUUID();
  const runAt = new Date(NOW.getTime() + (SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS + 1) * 1000);
  const payload = { entryId: "fixture-entry", planRevision: 7, scheduledAt: runAt.toISOString() };
  await service.scheduleJob({ type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY, dedupeKey, payload, runAt });
  const dispatchTime = new Date(runAt.getTime() - 30_000);
  queue.send.mockRejectedValueOnce(new Error("fixture queue failure"));
  await expect(service.dispatchScheduledJobsToQueue({ now: dispatchTime, limit: 1 })).rejects.toThrow("fixture queue failure");
  expect(await db.query.scheduledJobTable.findFirst({ where: { dedupeKey } })).toBeDefined();

  await expect(service.dispatchScheduledJobsToQueue({ now: dispatchTime, limit: 1 })).resolves.toBe(1);
  expect(queue.send).toHaveBeenLastCalledWith({ type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY, payload, runAt: runAt.toISOString() }, { delaySeconds: 30 });
  expect(await db.query.scheduledJobTable.findFirst({ where: { dedupeKey } })).toBeUndefined();
});
