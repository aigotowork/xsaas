import { describe, expect, test, vi } from "vitest";
import { SCHEDULED_JOB_TYPES } from "../jobs";
import { SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS } from "../contracts";
import { createSchedulerService } from "../scheduler";
import { createTestScheduler } from "./fixtures";

vi.mock("server-only", () => ({}));
const now = new Date("2026-05-29T10:00:00.000Z");
const type = SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY;
const input = { type, dedupeKey: "cms-publish:entry-1", payload: { entryId: "entry-1" } };

describe("scheduler persistence", () => {
  test("queues near-term jobs before removing the persisted duplicate", async () => {
    const { service, queue, repo } = createTestScheduler({ now: () => now });
    const order: string[] = [];
    vi.mocked(queue.send).mockImplementation(async () => {
      order.push("sent");
    });
    vi.mocked(repo.deleteByDedupe).mockImplementation(async () => {
      order.push("deleted");
    });
    const runAt = new Date(now.getTime() + 30_000);
    await expect(service.scheduleJob({ ...input, runAt })).resolves.toBe("queued");
    expect(queue.send).toHaveBeenCalledWith({ type, payload: input.payload, runAt: runAt.toISOString() }, { delaySeconds: 30 });
    expect(repo.deleteByDedupe).toHaveBeenCalledWith({ type, dedupeKey: input.dedupeKey });
    expect(order).toEqual(["sent", "deleted"]);
  });

  test("persists far-future jobs with the original dedupe key and time", async () => {
    const { service, queue, repo } = createTestScheduler({ now: () => now });
    const runAt = new Date(now.getTime() + (SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS + 1) * 1000);
    await expect(service.scheduleJob({ ...input, runAt })).resolves.toBe("persisted");
    expect(queue.send).not.toHaveBeenCalled();
    expect(repo.upsert).toHaveBeenCalledWith({ ...input, runAt, updatedAt: now });
  });

  test("waits for Queue acceptance before deleting a duplicate even when the provider returns metadata", async () => {
    const { repo } = createTestScheduler();
    const metadata = { metrics: { backlogCount: 1, backlogBytes: 128 } };
    const receipt = Promise.withResolvers<{ metadata: typeof metadata }>();
    const queue = { send: vi.fn(() => receipt.promise), sendBatch: vi.fn(async () => ({ metadata })) };
    const service = createSchedulerService({ repo, queue, now: () => now, createDedupeKey: () => input.dedupeKey });
    const scheduled = service.scheduleJob({ ...input, runAt: now });

    expect(queue.send).toHaveBeenCalledOnce();
    expect(repo.deleteByDedupe).not.toHaveBeenCalled();
    receipt.resolve({ metadata });
    await expect(scheduled).resolves.toBe("queued");
    expect(repo.deleteByDedupe).toHaveBeenCalledWith({ type, dedupeKey: input.dedupeKey });
  });

  test("dispatches in repo order, awaiting each send before its deletion", async () => {
    const { service, queue, repo } = createTestScheduler();
    const first = new Date(now.getTime() - 60_000);
    const second = new Date(now.getTime() + 45_000);
    vi.mocked(repo.listDue).mockResolvedValue([first, second].map((runAt, index) => ({
      ...input, id: `job-${index}`, runAt, createdAt: now, updatedAt: now,
    })));
    const order: string[] = [];
    vi.mocked(queue.send).mockImplementation(async (message) => {
      order.push(message.runAt);
    });
    vi.mocked(repo.deleteDispatched).mockImplementation(async (id) => {
      order.push(id);
    });
    await expect(service.dispatchScheduledJobsToQueue({ now, limit: 2 })).resolves.toBe(2);
    expect(repo.listDue).toHaveBeenCalledWith({ dispatchBefore: new Date(now.getTime() + SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS * 1000), limit: 2 });
    expect(queue.send).toHaveBeenNthCalledWith(1, { type, payload: input.payload, runAt: first.toISOString() }, { delaySeconds: 0 });
    expect(queue.send).toHaveBeenNthCalledWith(2, { type, payload: input.payload, runAt: second.toISOString() }, { delaySeconds: 45 });
    expect(order).toEqual([first.toISOString(), "job-0", second.toISOString(), "job-1"]);
  });

  test("a failed queue send retains the durable job for recovery", async () => {
    const { service, queue, repo } = createTestScheduler({ now: () => now });
    vi.mocked(queue.send).mockRejectedValue(new Error("queue unavailable"));
    await expect(service.scheduleJob({ ...input, runAt: now })).rejects.toThrow("queue unavailable");
    expect(repo.deleteByDedupe).not.toHaveBeenCalled();
    expect(repo.upsert).not.toHaveBeenCalled();
    vi.mocked(repo.listDue).mockResolvedValue([{ ...input, id: "job", runAt: now, createdAt: now, updatedAt: now }]);
    await expect(service.dispatchScheduledJobsToQueue({ now })).rejects.toThrow("queue unavailable");
    expect(repo.deleteDispatched).not.toHaveBeenCalled();
  });

  test("independent stores and clocks can replace the scheduling implementation", async () => {
    const first = createTestScheduler({ now: () => now });
    const second = createTestScheduler({ now: () => new Date(now.getTime() - SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS * 1000) });
    const runAt = new Date(now.getTime() + 1_000);
    await expect(first.service.scheduleJob({ ...input, runAt })).resolves.toBe("queued");
    await expect(second.service.scheduleJob({ ...input, runAt })).resolves.toBe("persisted");
    expect(first.repo.upsert).not.toHaveBeenCalled();
    expect(second.queue.send).not.toHaveBeenCalled();
  });
});
