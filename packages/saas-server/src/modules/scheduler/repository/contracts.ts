import type { ScheduledJobRecord } from "@xsaas/saas-server/modules/scheduler/model.ts";
import type { ScheduledJobPayload, ScheduledJobType } from "@xsaas/saas-server/modules/scheduler/jobs.ts";

export interface SchedulerRepo {
  deleteByDedupe(input: { type: ScheduledJobType; dedupeKey: string }): Promise<void>;
  upsert(input: { type: ScheduledJobType; dedupeKey: string; payload: ScheduledJobPayload; runAt: Date; updatedAt: Date }): Promise<void>;
  listDue(input: { dispatchBefore: Date; limit: number }): Promise<ScheduledJobRecord[]>;
  deleteDispatched(id: string): Promise<void>;
  listScheduledJobs(): Promise<ScheduledJobRecord[]>;
}
