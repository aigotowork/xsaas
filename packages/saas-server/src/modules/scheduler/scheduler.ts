import "server-only";

import { SCHEDULER_DISPATCH_LIMIT, SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS, type SchedulerService } from "./contracts";
import type { SchedulerDependencies } from "./ports";
import { CMS_REPURGE_ENTRIES_PER_MESSAGE, CMS_REPURGE_PATHNAME_MAX_LENGTH, CMS_REPURGE_PATHNAMES_PER_MESSAGE, type CmsRepurgeTarget, createScheduledQueueMessage, SCHEDULED_JOB_TYPES, type ScheduledJobPayload, type ScheduledJobType } from "./jobs";
import { chunk } from "@xsaas/saas-server/runtime/utils/async/chunk.ts";

// A `sendBatch` call takes at most 256 KB. Three full repurge messages stay below it.
const CMS_REPURGE_MESSAGES_PER_SEND = 3;

/** Bind one request/task's queue, durable repo and clock; no global resource acquisition. */
export function createSchedulerService({ repo, queue, now, createDedupeKey }: SchedulerDependencies): SchedulerService {
  return {
    scheduleJob: async ({ type, dedupeKey = createDedupeKey(), payload, runAt }) => {
      const delaySeconds = getDelaySeconds({ runAt, now: now() });
      if (delaySeconds <= SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS) {
        await queue.send(createScheduledQueueMessage({ type, payload, runAt }), { delaySeconds });
        await repo.deleteByDedupe({ type, dedupeKey });
        return "queued";
      }
      await repo.upsert({ type, dedupeKey, payload, runAt, updatedAt: now() });
      return "persisted";
    },
    deleteScheduledJobs: (input) => repo.deleteByDedupe(input),
    dispatchScheduledJobsToQueue: async ({ now: dispatchTime, limit = SCHEDULER_DISPATCH_LIMIT }) => {
      const dispatchBefore = new Date(dispatchTime.getTime() + SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS * 1000);
      const jobs = await repo.listDue({ dispatchBefore, limit });
      let dispatchedCount = 0;
      for (const job of jobs) {
        await queue.send(createScheduledQueueMessage({ type: job.type, payload: job.payload, runAt: job.runAt }), {
          delaySeconds: getDelaySeconds({ runAt: job.runAt, now: dispatchTime }),
        });
        await repo.deleteDispatched(job.id);
        dispatchedCount += 1;
      }
      return dispatchedCount;
    },
    enqueueTeamSessionsRefresh,
    enqueueBillingCancelSubscription,
    enqueueCmsRepurge,
  };

  async function sendOrPersistFallback<T extends ScheduledJobType>({
    type,
    dedupeKey,
    payload,
  }: {
    type: T;
    dedupeKey: string;
    payload: ScheduledJobPayload<T>;
  }): Promise<void> {
    const runAt = now();
    try {
      await queue.send(createScheduledQueueMessage({ type, payload, runAt }));
    } catch {
      console.warn("Queue send failed; persisting job to durable outbox for cron recovery", {
        type,
        dedupeKey,
      });
      await repo.upsert({ type, dedupeKey, payload, runAt, updatedAt: runAt });
    }
  }

  // Refreshing member sessions fans out to D1 + KV work per member — far too slow to run
  // inline in a webhook Stripe expects to ack quickly, or in a user-facing action. Offload
  // it to the scheduler queue.
  async function enqueueTeamSessionsRefresh(teamId: string): Promise<void> {
    await sendOrPersistFallback({
      type: SCHEDULED_JOB_TYPES.TEAM_SESSIONS_REFRESH,
      dedupeKey: `team-sessions-refresh:${teamId}`,
      payload: { teamId },
    });
  }

  // A ban must never be blocked by a Stripe network call, so a failed cancel is retried here
  // instead of thrown. The handler is idempotent: re-cancelling an already-cancelled subscription
  // is a no-op, and one Stripe no longer knows counts as done.
  async function enqueueBillingCancelSubscription({
    teamId,
    subscriptionId,
  }: {
    teamId: string;
    subscriptionId: string;
  }): Promise<void> {
    await sendOrPersistFallback({
      type: SCHEDULED_JOB_TYPES.BILLING_CANCEL_SUBSCRIPTION,
      dedupeKey: `billing-cancel:${teamId}:${subscriptionId}`,
      payload: { teamId, subscriptionId },
    });
  }

  // Fire-once by design: the job handler runs the purge without a warm and without this enqueue, so a
  // delayed purge never schedules another one. The navigations and scopes ride on the first message.
  async function enqueueCmsRepurge({
    entries,
    entryChange,
    knownPagePathnames,
    navigationKeys,
    scopes,
    delaySeconds,
  }: CmsRepurgeTarget & { delaySeconds: number }): Promise<void> {
    const runAt = new Date(now().getTime() + delaySeconds * 1000);
    // A longer path cannot ride a message. The subtree prefix and the TTL still bound its copy.
    const pathnames = knownPagePathnames.filter(
      (pathname) => pathname.length <= CMS_REPURGE_PATHNAME_MAX_LENGTH,
    );
    const entryParts = chunk({ items: entries, size: CMS_REPURGE_ENTRIES_PER_MESSAGE });
    const pathnameParts = chunk({ items: pathnames, size: CMS_REPURGE_PATHNAMES_PER_MESSAGE });
    const messageCount = Math.max(1, entryParts.length, pathnameParts.length);
    const payloads = Array.from({ length: messageCount }, (__, index) => ({
      entries: entryParts[index] ?? [],
      entryChange,
      knownPagePathnames: pathnameParts[index] ?? [],
      ...(index === 0 ? { navigationKeys, scopes } : {}),
    }));
    const messages = payloads.map((payload) => ({
      body: createScheduledQueueMessage({
        type: SCHEDULED_JOB_TYPES.CMS_REPURGE,
        payload,
        runAt,
      }),
      delaySeconds,
    }));

    for (const batch of chunk({ items: messages, size: CMS_REPURGE_MESSAGES_PER_SEND })) {
      await queue.sendBatch(batch);
    }
  }
}

function getDelaySeconds({ runAt, now }: { runAt: Date; now: Date }): number {
  return Math.max(0, Math.ceil((runAt.getTime() - now.getTime()) / 1000));
}
