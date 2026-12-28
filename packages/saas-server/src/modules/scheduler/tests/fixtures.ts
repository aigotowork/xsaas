import { vi } from "vitest";
import type { SchedulerQueuePort, SchedulerDependencies } from "../ports";
import { createSchedulerService } from "../scheduler";

export function createTestScheduler(input: Partial<SchedulerDependencies> = {}) {
  const repo: SchedulerDependencies["repo"] = {
    deleteByDedupe: vi.fn(async () => undefined), upsert: vi.fn(async () => undefined),
    listDue: vi.fn(async () => []), deleteDispatched: vi.fn(async () => undefined),
  };
  const queue: SchedulerQueuePort = { send: vi.fn(async () => undefined), sendBatch: vi.fn(async () => undefined) };
  return { repo, queue, service: createSchedulerService({ repo, queue, now: () => new Date(), createDedupeKey: () => "test-dedupe", ...input }) };
}
