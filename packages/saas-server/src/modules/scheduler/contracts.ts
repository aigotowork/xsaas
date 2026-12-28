import type { CmsRepurgeTarget, ScheduledJobPayload, ScheduledJobType, ScheduledQueueMessage } from "./jobs";
import type { ScheduledJobRecord } from "./model";

export const SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS = 60 * 60 * 24;
export const SCHEDULER_DISPATCH_LIMIT = 200;

export interface ScheduleJobInput<T extends ScheduledJobType = ScheduledJobType> {
  type: T;
  dedupeKey?: string;
  payload: ScheduledJobPayload<T>;
  runAt: Date;
}

export interface DeleteScheduledJobsInput {
  type: ScheduledJobType;
  dedupeKey: string;
}

/** Trusted producers schedule durable work; dispatch sends before deleting each pending row. */
export interface SchedulerService {
  scheduleJob<T extends ScheduledJobType>(input: ScheduleJobInput<T>): Promise<"queued" | "persisted">;
  deleteScheduledJobs(input: DeleteScheduledJobsInput): Promise<void>;
  dispatchScheduledJobsToQueue(input: { now: Date; limit?: number }): Promise<number>;
  enqueueTeamSessionsRefresh(teamId: string): Promise<void>;
  enqueueBillingCancelSubscription(input: { teamId: string; subscriptionId: string }): Promise<void>;
  enqueueCmsRepurge(input: CmsRepurgeTarget & { delaySeconds: number }): Promise<void>;
}

export interface ScheduledJobRunner {
  runScheduledJob(message: ScheduledQueueMessage & { queueMessageId?: string }): Promise<void>;
}

export interface SchedulerDelivery {
  id: string;
  attempts: number;
  body: ScheduledQueueMessage;
  ack(): void;
  retry(input: { delaySeconds: number }): void;
}

export interface SchedulerBatch {
  messages: readonly SchedulerDelivery[];
}

/** Create per invocation. Cron time is the original scheduled time; queue eligibility uses wall time. */
export interface SchedulerWorker {
  handleSchedulerCron(input: { now: Date }): Promise<number>;
  handleSchedulerQueue(batch: SchedulerBatch): Promise<void>;
}

/** @aiPurpose Expose the existing Queue sample ceiling to diagnostics consumers. */
export const SCHEDULER_QUEUE_PREVIEW_LIMIT = 50;

type ScheduledJobAdminRow = ScheduledJobRecord;
export type ScheduledJobTableRow = Omit<
  Pick<ScheduledJobAdminRow, "id" | "type" | "dedupeKey" | "payload" | "runAt">,
  "runAt"
> & {
  runAt: string;
};

export interface CloudflareQueuePreviewMessage {
  attempts: number;
  body: string;
  id: string;
  metadata?: Record<string, unknown>;
  timestamp_ms: number;
}

interface QueuePreviewAdminMessage {
  id: string;
  attempts: number;
  body: unknown;
  bodyText: string;
  metadata: Record<string, unknown>;
  publishedAt: Date;
}

export type QueueMessageTableRow = Omit<QueuePreviewAdminMessage, "body" | "publishedAt"> & {
  publishedAt: string;
};

export type QueuePreviewState =
  | {
      status: "ready";
      queueId: string;
      queueName: string;
      messages: QueuePreviewAdminMessage[];
    }
  | {
      status: "missing-config";
      queueName: string;
      missing: string[];
    }
  | {
      status: "not-found";
      queueName: string;
      message: string;
    }
  | {
      status: "error";
      queueName: string;
      message: string;
    };

export type QueuePreviewTableState =
  | Exclude<QueuePreviewState, { status: "ready" }>
  | (Omit<Extract<QueuePreviewState, { status: "ready" }>, "messages"> & {
      messages: QueueMessageTableRow[];
    });

export type QueueMetricsState =
  | ({
      status: "ready";
      queueName: string;
      oldestMessageTimestamp: Date | null;
      backlogBytes: number;
      backlogCount: number;
    })
  | {
      status: "missing-binding";
      message: string;
      queueName: string;
    }
  | {
      status: "error";
      message: string;
      queueName: string;
    };

export type QueueMetricsTableState =
  | Exclude<QueueMetricsState, { status: "ready" }>
  | (Omit<Extract<QueueMetricsState, { status: "ready" }>, "oldestMessageTimestamp"> & {
      oldestMessageTimestamp: string | null;
    });

export interface SchedulerDiagnostics {
  listScheduledJobsForAdmin(): Promise<ScheduledJobAdminRow[]>;
  getSchedulerQueueMetricsForAdmin(): Promise<QueueMetricsState>;
  previewSchedulerQueueForAdmin(): Promise<QueuePreviewState>;
}

