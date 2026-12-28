import type { ScheduledJobPayload, ScheduledJobType } from "./jobs";

export interface ScheduledJobRecord {
  id: string;
  type: ScheduledJobType;
  dedupeKey: string;
  payload: ScheduledJobPayload;
  runAt: Date;
  createdAt: Date;
  updatedAt: Date;
}
