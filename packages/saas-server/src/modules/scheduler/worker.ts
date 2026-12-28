import "server-only";

import { OAUTH_MAINTENANCE_INTERVAL_MINUTES } from "@xsaas/saas-server/modules/oauth/policy/oauth.ts";
import { RETENTION_SWEEP_INTERVAL_MINUTES } from "@xsaas/saas-server/runtime/policy/retention.ts";
import { SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS, type SchedulerDelivery, type SchedulerWorker, type SchedulerBatch } from "./contracts";
import type { SchedulerWorkerDependencies } from "./ports";
import { EMAIL_TEMPLATE_TYPES, SCHEDULED_JOB_TYPES } from "./jobs";
import { recordSpanException, withSpan } from "@xsaas/saas-cloudflare/runtime/trace.ts";

// KV keys that pace the sweeps. Renaming one restarts that cadence once.
const OAUTH_MAINTENANCE_TASK = "oauth";
const RETENTION_TASK = "retention";
const JOB_RETRY_BASE_DELAY_SECONDS = 30;
const DEFAULT_QUEUE_MAX_RETRIES = 5;

const JOB_SPAN_NAME = "app.scheduler.job";
const MAINTENANCE_SPAN_NAME = "app.scheduler.maintenance";
const JOB_TYPE_ATTRIBUTE = "app.scheduler.job_type";
const ATTEMPTS_ATTRIBUTE = "app.scheduler.attempts";
const EMAIL_TEMPLATE_ATTRIBUTE = "app.scheduler.email_template";
const TASK_ATTRIBUTE = "app.scheduler.task";
const OUTCOME_ATTRIBUTE = "app.scheduler.outcome";
const DLQ_IMMINENT_ATTRIBUTE = "app.scheduler.dlq_imminent";
// The queue body is not validated before the span, so an unknown value collapses to this.
const UNKNOWN_ATTRIBUTE_VALUE = "unknown";

const JOB_OUTCOME = {
  ACKED: "acked",
  DEFERRED: "deferred",
  RETRIED: "retried",
} as const;

// A task span is `ok` or `failed`. A paced claim span is `skipped_not_claimed` or `dispatched`, and
// each task it dispatched reports its own result, so a child failure never shows on the claim span.
const MAINTENANCE_OUTCOME = {
  DISPATCHED: "dispatched",
  FAILED: "failed",
  OK: "ok",
  SKIPPED_NOT_CLAIMED: "skipped_not_claimed",
} as const;

// Span values for `app.scheduler.task`, each with the label the failure log has always used.
const MAINTENANCE_TASK_LABELS = {
  scheduled_job_dispatch: "scheduled job dispatch",
  auth_retention: "expired authentication records purge",
  excess_cms_version_purge: "excess CMS version history purge",
  expired_api_key_purge: "expired API key purge",
  expired_team_invitation_purge: "expired team invitation purge",
  oauth_expired_cimd_prune: "OAuth expired CIMD mirror pruning",
  oauth_expired_data_purge: "OAuth expired data purge",
  oauth_maintenance: "OAuth maintenance",
  oauth_verified_client_renewal: "OAuth verified client renewal",
  orphaned_r2_object_purge: "orphaned R2 object purge",
  retention_maintenance: "retention maintenance",
  email_recovery: "email work recovery",
  email_retention: "email retention",
  notification_retention: "notification retention",
  trial_reservation_recovery: "trial reservation recovery sweep",
  billing_fulfillment_recovery: "billing fulfillment recovery",
  analytics_delivery_recovery: "analytics delivery recovery",
  analytics_source_recovery: "analytics commerce source recovery",
  promotion_onboarding_recovery: "promotion onboarding recovery",
  promotion_reward_recovery: "promotion reward recovery",
  promotion_payment_recovery: "promotion referral payment recovery",
} as const;

const KNOWN_JOB_TYPES: ReadonlySet<string> = new Set(Object.values(SCHEDULED_JOB_TYPES));
const KNOWN_EMAIL_TEMPLATES: ReadonlySet<string> = new Set(Object.values(EMAIL_TEMPLATE_TYPES));

export function createSchedulerWorker({ dispatch, runJob, createEmail, claimPacedRun, maintenance, now: wallNow, maxRetries = DEFAULT_QUEUE_MAX_RETRIES }: SchedulerWorkerDependencies): SchedulerWorker {
  return { handleSchedulerCron, handleSchedulerQueue };

  function getRetryDelaySeconds(attempts: number): number {
    const delaySeconds = JOB_RETRY_BASE_DELAY_SECONDS * Math.max(1, attempts);
    return Math.min(delaySeconds, SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS);
  }

  function getSecondsUntilRunAt(runAt: string): number {
    return Math.ceil((new Date(runAt).getTime() - wallNow().getTime()) / 1000);
  }

  function runMaintenanceTask({
    task,
    run,
  }: {
    task: MaintenanceTask;
    run: () => Promise<unknown>;
  }): Promise<void> {
    return runMaintenanceSpan({
      task,
      run: async () => {
        await run();

        return MAINTENANCE_OUTCOME.OK;
      },
    });
  }

  // Every maintenance task gets its own settlement: the cron promise is what `waitUntil` keeps the
  // isolate alive for, so one rejection short-circuiting a sibling would cut that sibling's work off
  // mid-flight. Never rejects, which is what makes the `Promise.all`s below safe.
  async function runMaintenanceSpan({
    task,
    run,
  }: {
    task: MaintenanceTask;
    run: () => Promise<MaintenanceOutcome>;
  }): Promise<void> {
    await withSpan({
      name: MAINTENANCE_SPAN_NAME,
      run: async (span) => {
        span.setAttribute(TASK_ATTRIBUTE, task);

        try {
          span.setAttribute(OUTCOME_ATTRIBUTE, await run());
        } catch (error) {
          console.error(`handleSchedulerCron: ${MAINTENANCE_TASK_LABELS[task]} failed`, error);
          recordSpanException({ span, error });
          span.setAttribute(OUTCOME_ATTRIBUTE, MAINTENANCE_OUTCOME.FAILED);
        }
      },
    });
  }

  // OAuth housekeeping: provider GC, stale CIMD mirror pruning, and the renewal touch that keeps
  // verified clients' KV records alive. They are independent, so they settle independently.
  //
  // Queue dispatch and trial recovery need every 5-minute tick; these do not. Their deadlines are
  // days wide and the provider sweep pays two KV list operations per call, so KV holds the last run
  // and the claim below skips the ticks in between.
  async function runOAuthMaintenance(now: Date): Promise<void> {
    await runMaintenanceSpan({
      task: "oauth_maintenance",
      run: async () => {
        const claimed = await claimPacedRun({
          task: OAUTH_MAINTENANCE_TASK,
          now,
          intervalMinutes: OAUTH_MAINTENANCE_INTERVAL_MINUTES,
        });

        if (!claimed) {
          return MAINTENANCE_OUTCOME.SKIPPED_NOT_CLAIMED;
        }

        await Promise.all([
          runMaintenanceTask({
            task: "oauth_expired_cimd_prune",
            run: () => maintenance.pruneOAuthApps({ now }),
          }),
          runMaintenanceTask({
            task: "oauth_expired_data_purge",
            run: () => maintenance.purgeOAuthData({ now }),
          }),
          runMaintenanceTask({
            task: "oauth_verified_client_renewal",
            run: () => maintenance.renewOAuthClients({ now }),
          }),
        ]);

        return MAINTENANCE_OUTCOME.DISPATCHED;
      },
    });
  }

  // Data retention: delete the rows whose own lifetime has run out. Nothing here changes what the
  // app allows — a revoked or expired credential is already refused everywhere — so these deletes
  // only reclaim storage and shorten how long dead personal data is kept.
  //
  // Paced like the OAuth sweeps: the deadlines are days wide, so most 5-minute ticks skip them. Each
  // table settles separately, because one failing must not cost the other its run.
  async function runRetentionMaintenance(now: Date): Promise<void> {
    await runMaintenanceSpan({
      task: "retention_maintenance",
      run: async () => {
        const claimed = await claimPacedRun({
          task: RETENTION_TASK,
          now,
          intervalMinutes: RETENTION_SWEEP_INTERVAL_MINUTES,
        });

        if (!claimed) {
          return MAINTENANCE_OUTCOME.SKIPPED_NOT_CLAIMED;
        }

        const purgeOrphanedObjects = maintenance.purgeOrphanedObjects;
        await Promise.all([
          runMaintenanceTask({ task: "auth_retention", run: () => maintenance.purgeAuthRecords({ now }) }),
          runMaintenanceTask({ task: "email_retention", run: async () => (await createEmail()).maintenance.runEmailRetention({ now }) }),
          runMaintenanceTask({ task: "notification_retention", run: () => maintenance.retainNotifications({ now }) }),
          runMaintenanceTask({ task: "expired_api_key_purge", run: () => maintenance.purgeApiKeys({ now }) }),
          runMaintenanceTask({ task: "expired_team_invitation_purge", run: () => maintenance.purgeTeamInvitations({ now }) }),
          runMaintenanceTask({ task: "excess_cms_version_purge", run: () => maintenance.purgeCmsVersions({ now }) }),
          ...(purgeOrphanedObjects
            ? [runMaintenanceTask({ task: "orphaned_r2_object_purge", run: () => purgeOrphanedObjects({ now }) })]
            : []),
        ]);

        return MAINTENANCE_OUTCOME.DISPATCHED;
      },
    });
  }

  async function handleSchedulerCron({ now }: { now: Date }): Promise<number> {
    let scheduledJobsCount = 0;
    await runMaintenanceSpan({
      task: "scheduled_job_dispatch",
      run: async () => {
        scheduledJobsCount = await dispatch({ now });

        return MAINTENANCE_OUTCOME.OK;
      },
    });

    // Error-isolated per task, so the sweeps run concurrently and neither can take the other — or
    // the queue dispatch above — down with it.
    const recoverTrialReservations = maintenance.recoverTrialReservations;
    await Promise.all([
      ...(recoverTrialReservations ? [runMaintenanceTask({ task: "trial_reservation_recovery", run: () => recoverTrialReservations({ now }) })] : []),
      runMaintenanceTask({ task: "email_recovery", run: async () => (await createEmail()).maintenance.recoverEmailWork({ now }) }),
      runMaintenanceTask({ task: "billing_fulfillment_recovery", run: () => maintenance.recoverBillingFulfillment({ now }) }),
      runOAuthMaintenance(now),
      runMaintenanceTask({ task: "analytics_delivery_recovery", run: () => maintenance.recoverAnalyticsDelivery({ now }) }),
      runMaintenanceTask({ task: "analytics_source_recovery", run: () => maintenance.recoverAnalyticsSources({ now }) }),
      runMaintenanceTask({ task: "promotion_onboarding_recovery", run: () => maintenance.recoverPromotionOnboarding({ now }) }),
      runMaintenanceTask({ task: "promotion_reward_recovery", run: () => maintenance.recoverPromotionRewards({ now }) }),
      runMaintenanceTask({ task: "promotion_payment_recovery", run: () => maintenance.recoverPromotionPayments({ now }) }),
      runRetentionMaintenance(now),
    ]);

    return scheduledJobsCount;
  }

  async function handleSchedulerQueue(batch: SchedulerBatch): Promise<void> {
    for (const message of batch.messages) {
      await withSpan({
        name: JOB_SPAN_NAME,
        run: async (span) => {
          if (span.isTraced) {
            span.setAttributes(getJobSpanAttributes(message));
          }

          span.setAttribute(OUTCOME_ATTRIBUTE, await processSchedulerMessage({ message, span }));
        },
      });
    }
  }

  async function processSchedulerMessage({
    message,
    span,
  }: {
    message: SchedulerDelivery;
    span: Span;
  }): Promise<JobOutcome> {
    try {
      if (typeof message.body?.type === "string" && message.body.type.startsWith("cf.email.sending.message.")) {
        await (await createEmail()).events.handleEmailSendingEvent({ body: message.body });
        message.ack();
        return JOB_OUTCOME.ACKED;
      }
      const secondsUntilRun = getSecondsUntilRunAt(message.body.runAt);

      if (secondsUntilRun > 0) {
        message.retry({
          delaySeconds: Math.min(secondsUntilRun, SCHEDULER_QUEUE_DELAY_LIMIT_SECONDS),
        });
        return JOB_OUTCOME.DEFERRED;
      }

      await runJob({ ...message.body, queueMessageId: message.id });
      message.ack();
      return JOB_OUTCOME.ACKED;
    } catch (error) {
      const jobType = message.body?.type;
      // Cloudflare Queues counts attempts starting at 1 (1 initial delivery + maxRetries retries).
      if (message.attempts > maxRetries) {
        span.setAttribute(DLQ_IMMINENT_ATTRIBUTE, true);
        console.error("Scheduled job reached max retries and will route to DLQ", {
          error,
          messageId: message.id,
          type: jobType,
          attempts: message.attempts,
          maxRetries,
        });
      } else {
        console.error("Scheduled job failed", {
          error,
          messageId: message.id,
          type: jobType,
          attempts: message.attempts,
        });
      }
      recordSpanException({ span, error });

      message.retry({
        delaySeconds: getRetryDelaySeconds(message.attempts),
      });
      return JOB_OUTCOME.RETRIED;
    }
  }

  // Reads the payload defensively: it is unvalidated here, and a throw would skip the retry below.
  function getJobSpanAttributes(message: SchedulerDelivery): Record<string, string | number> {
    const body = typeof message.body === "object" && message.body !== null
      ? (message.body as { payload?: unknown; type?: unknown })
      : {};
    const { payload, type } = body;
    const attributes: Record<string, string | number> = {
      [JOB_TYPE_ATTRIBUTE]: toKnownValue({ value: type, known: KNOWN_JOB_TYPES }),
      [ATTEMPTS_ATTRIBUTE]: message.attempts,
    };

    if (type === SCHEDULED_JOB_TYPES.EMAIL_SEND) {
      const template = typeof payload === "object" && payload !== null && "template" in payload
        ? payload.template
        : undefined;

      attributes[EMAIL_TEMPLATE_ATTRIBUTE] = toKnownValue({ value: template, known: KNOWN_EMAIL_TEMPLATES });
    }

    return attributes;
  }

  function toKnownValue({ value, known }: { value: unknown; known: ReadonlySet<string> }): string {
    return typeof value === "string" && known.has(value) ? value : UNKNOWN_ATTRIBUTE_VALUE;
  }
}

type JobOutcome = typeof JOB_OUTCOME[keyof typeof JOB_OUTCOME];
type MaintenanceTask = keyof typeof MAINTENANCE_TASK_LABELS;
type MaintenanceOutcome = typeof MAINTENANCE_OUTCOME[keyof typeof MAINTENANCE_OUTCOME];
