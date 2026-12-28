import "server-only";
import { createScheduledQueueMessage, SCHEDULED_JOB_TYPES } from "@xsaas/saas-server/modules/scheduler/jobs.ts";
import type { AnalyticsQueue } from "../server/ports";

export function createAnalyticsQueue({ queue, now }: { queue: Queue; now(): number }): AnalyticsQueue {
  return {
    async enqueue({ recordId, runAt }) {
      await queue.send(createScheduledQueueMessage({ type: SCHEDULED_JOB_TYPES.ANALYTICS_DELIVER,
        payload: { recordId }, runAt: new Date(runAt) }), { delaySeconds: Math.max(0, Math.ceil((runAt - now()) / 1000)) });
    },
    async enqueueBatch({ recordIds, runAt }) {
      await queue.sendBatch(recordIds.map((recordId) => ({ body: createScheduledQueueMessage({
        type: SCHEDULED_JOB_TYPES.ANALYTICS_DELIVER, payload: { recordId }, runAt: new Date(runAt),
      }) })));
    },
  };
}
