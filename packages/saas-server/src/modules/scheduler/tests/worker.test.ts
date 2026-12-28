import { afterEach, describe, expect, test, vi } from "vitest";

import { APP_KV_PREFIXES } from "@xsaas/saas-server/runtime/policy/cache/kv-prefixes.ts";
import { OAUTH_MAINTENANCE_INTERVAL_MINUTES } from "@xsaas/saas-server/modules/oauth/policy/oauth.ts";
import { RETENTION_SWEEP_INTERVAL_MINUTES } from "@xsaas/saas-server/runtime/policy/retention.ts";
import { EMAIL_TEMPLATE_TYPES, SCHEDULED_JOB_TYPES, type ScheduledQueueMessage } from "@xsaas/saas-server/modules/scheduler/jobs.ts";

const {
  dispatchScheduledJobsToQueueMock,
  pruneExpiredUnverifiedCimdOAuthAppsMock,
  purgeExpiredOAuthDataMock,
  renewVerifiedOAuthClientsMock,
  runScheduledJobMock,
  settleStaleTrialReservationsMock,
  recoverPaidPurchasesMock,
  ensureDueGrantsMock,
  recoverEmailWorkMock,
  runEmailRetentionMock,
  purgeExpiredAuthRecordsMock,
  cleanupExpiredNotificationsMock,
  handleEmailSendingEventMock,
  recoverPromotionOnboardingMock,
  recoverPromotionRewardsMock,
  recoverReferralPaymentsMock,
} = vi.hoisted(() => ({
  dispatchScheduledJobsToQueueMock: vi.fn(),
  pruneExpiredUnverifiedCimdOAuthAppsMock: vi.fn(),
  purgeExpiredOAuthDataMock: vi.fn(),
  renewVerifiedOAuthClientsMock: vi.fn(),
  runScheduledJobMock: vi.fn(),
  settleStaleTrialReservationsMock: vi.fn(),
  recoverPaidPurchasesMock: vi.fn(),
  ensureDueGrantsMock: vi.fn(),
  recoverEmailWorkMock: vi.fn(),
  runEmailRetentionMock: vi.fn(),
  purgeExpiredAuthRecordsMock: vi.fn(),
  cleanupExpiredNotificationsMock: vi.fn(),
  handleEmailSendingEventMock: vi.fn(),
  recoverPromotionOnboardingMock: vi.fn(),
  recoverPromotionRewardsMock: vi.fn(),
  recoverReferralPaymentsMock: vi.fn(),
}));

// One record per span, so a test can find a span by its task or job type.
const { recordedSpans } = vi.hoisted(() => ({
  recordedSpans: [] as Array<{
    name: string;
    attributes: Record<string, unknown>;
    exceptions: unknown[];
  }>,
}));

vi.mock("@xsaas/saas-cloudflare/runtime/trace.ts", () => ({
  withSpan: ({ name, run }: { name: string; run: (span: unknown) => Promise<unknown> }) => {
    const record = { name, attributes: {} as Record<string, unknown>, exceptions: [] as unknown[] };
    const span = {
      isTraced: true,
      record,
      setAttribute: (key: string, value: unknown) => {
        record.attributes[key] = value;
        return span;
      },
      setAttributes: (values: Record<string, unknown>) => {
        Object.assign(record.attributes, values);
        return span;
      },
    };

    recordedSpans.push(record);
    return run(span);
  },
  recordSpanException: ({ span, error }: { span: { record: { exceptions: unknown[] } }; error: unknown }) => {
    span.record.exceptions.push(error);
  },
}));

vi.mock("server-only", () => ({}));
import { createSchedulerWorker } from "../worker";
import { claimPacedRun } from "../paced-run";
import type { SchedulerBatch } from "../contracts";

let billingConfigured = false;
function createWorker(kv = createPacingKV()) {
  return createSchedulerWorker({
    dispatch: dispatchScheduledJobsToQueueMock,
    runJob: runScheduledJobMock,
    createEmail: async () => ({
      worker: { acceptLegacyEmail: vi.fn(), parseInboundEmail: vi.fn(), dispatchEmail: vi.fn() },
      maintenance: { recoverEmailWork: recoverEmailWorkMock, runEmailRetention: runEmailRetentionMock },
      events: { handleEmailSendingEvent: handleEmailSendingEventMock, recordEmailDeliveryEvent: vi.fn() },
    }),
    claimPacedRun: (input) => claimPacedRun({ ...input, kv }),
    maintenance: {
      purgeAuthRecords: purgeExpiredAuthRecordsMock,
      recoverTrialReservations: billingConfigured ? settleStaleTrialReservationsMock : undefined,
      recoverBillingFulfillment: async ({ now }) => {
        await recoverPaidPurchasesMock({ now });
        await ensureDueGrantsMock({ now });
      },
      recoverAnalyticsDelivery: vi.fn(), recoverAnalyticsSources: vi.fn(),
      recoverPromotionOnboarding: recoverPromotionOnboardingMock,
      recoverPromotionRewards: recoverPromotionRewardsMock,
      recoverPromotionPayments: recoverReferralPaymentsMock,
      pruneOAuthApps: pruneExpiredUnverifiedCimdOAuthAppsMock,
      purgeOAuthData: purgeExpiredOAuthDataMock,
      renewOAuthClients: renewVerifiedOAuthClientsMock,
      retainNotifications: cleanupExpiredNotificationsMock,
      purgeApiKeys: vi.fn(), purgeTeamInvitations: vi.fn(), purgeCmsVersions: vi.fn(),
    },
    now: () => new Date(),
  });
}
function handleSchedulerQueue(batch: SchedulerBatch): Promise<void> {
  return createWorker().handleSchedulerQueue(batch);
}

const JOB_SPAN_NAME = "app.scheduler.job";
const MAINTENANCE_SPAN_NAME = "app.scheduler.maintenance";
const OUTCOME_ATTRIBUTE = "app.scheduler.outcome";
const TASK_ATTRIBUTE = "app.scheduler.task";

function createMessage({
  attempts = 1,
  body,
  runAt,
}: {
  attempts?: number;
  body?: Omit<ScheduledQueueMessage, "runAt">;
  runAt: Date;
}) {
  return {
    id: "message-1",
    attempts,
    body: {
      ...(body ?? {
        type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY,
        payload: {
          entryId: "entry-1",
        },
      }),
      runAt: runAt.toISOString(),
    } as ScheduledQueueMessage,
    ack: vi.fn(),
    retry: vi.fn(),
  };
}

function spansNamed(name: string) {
  return recordedSpans.filter((span) => span.name === name);
}

function maintenanceSpan(task: string) {
  return spansNamed(MAINTENANCE_SPAN_NAME).find((span) => span.attributes[TASK_ATTRIBUTE] === task);
}

// The application chooses whether to supply trial recovery; the worker only consumes that capability.
function stubBillingConfigured(configured: boolean) {
  billingConfigured = configured;
}

// Makes a mocked sweep finish a macrotask later than its siblings and report whether it actually
// finished, so a test can tell "started" apart from "settled".
function trackSettlement(mock: ReturnType<typeof vi.fn>) {
  let isSettled = false;

  mock.mockImplementationOnce(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 5);
    });
    isSettled = true;
  });

  return () => isSettled;
}

const OAUTH_PACING_KEY = `${APP_KV_PREFIXES.maintenanceRun}oauth`;

// The OAuth sweeps are paced by a KV stamp instead of the cron cadence, so every cron run needs a
// namespace. In-memory, so a test can seed "ran at T" or leave it empty for "never ran".
function createPacingKV(lastRunAt?: Date) {
  const store = new Map<string, string>();

  if (lastRunAt) {
    store.set(OAUTH_PACING_KEY, lastRunAt.toISOString());
  }

  return {
    store,
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    put: vi.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
  };
}

function runCron({ now, kv = createPacingKV() }: { now: Date; kv?: ReturnType<typeof createPacingKV> }) {
  return { kv, result: createWorker(kv).handleSchedulerCron({ now }) };
}

describe("scheduler worker", () => {
  afterEach(() => {
    billingConfigured = false;
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    recordedSpans.length = 0;
  });

  test("platform lifecycle events bypass scheduler runAt and retry only handler I/O failure", async () => {
    const message = createMessage({ runAt: new Date() });
    Object.assign(message, { body: { type: "cf.email.sending.message.delivered", metadata: { eventSchemaVersion: 1 } } });
    const batch = { messages: [message] } as unknown as MessageBatch<ScheduledQueueMessage>;
    await handleSchedulerQueue(batch);
    expect(handleEmailSendingEventMock).toHaveBeenCalledWith({ body: message.body });
    expect(runScheduledJobMock).not.toHaveBeenCalled();
    expect(message.ack).toHaveBeenCalledTimes(1);
    handleEmailSendingEventMock.mockRejectedValueOnce(new Error("fixture event D1 outage"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await handleSchedulerQueue(batch);
    expect(message.retry).toHaveBeenCalled();
    expect(message.ack).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });

  test("existing paced retention independently settles auth, email and notification cleanup", async () => {
    cleanupExpiredNotificationsMock.mockRejectedValueOnce(new Error("fixture notification cleanup failure"));
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const now = new Date("2026-05-29T10:00:00.000Z");
    await runCron({ now }).result;
    expect(recoverEmailWorkMock).toHaveBeenCalled();
    expect(runEmailRetentionMock).toHaveBeenCalled();
    expect(cleanupExpiredNotificationsMock).toHaveBeenCalled();
    expect(maintenanceSpan("email_retention")?.attributes[OUTCOME_ATTRIBUTE]).toBe("ok");
    expect(purgeExpiredAuthRecordsMock).toHaveBeenCalledWith({ now });
    expect(maintenanceSpan("auth_retention")?.attributes[OUTCOME_ATTRIBUTE]).toBe("ok");
    expect(maintenanceSpan("notification_retention")?.attributes[OUTCOME_ATTRIBUTE]).toBe("failed");
    errorLog.mockRestore();
  });

  test("a failing auth sweep waits for surviving retention work to settle", async () => {
    const now = new Date("2026-05-29T10:00:00.000Z");
    const failure = new Error("auth retention D1 unavailable");
    purgeExpiredAuthRecordsMock.mockRejectedValueOnce(failure);
    const emailSettled = trackSettlement(runEmailRetentionMock);
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await runCron({ now }).result;

    expect(emailSettled()).toBe(true);
    expect(cleanupExpiredNotificationsMock).toHaveBeenCalled();
    expect(maintenanceSpan("auth_retention")?.attributes[OUTCOME_ATTRIBUTE]).toBe("failed");
    expect(maintenanceSpan("auth_retention")?.exceptions).toEqual([failure]);
    expect(maintenanceSpan("email_retention")?.attributes[OUTCOME_ATTRIBUTE]).toBe("ok");
    errorLog.mockRestore();
  });

  test("auth retention shares the existing retention claim and original scheduled time", async () => {
    const now = new Date("2026-05-29T10:00:00.000Z");
    const kv = createPacingKV();
    const retentionKey = `${APP_KV_PREFIXES.maintenanceRun}retention`;

    await runCron({ now, kv }).result;
    await runCron({ now: new Date(now.getTime() + RETENTION_SWEEP_INTERVAL_MINUTES * 30_000), kv }).result;

    expect(purgeExpiredAuthRecordsMock).toHaveBeenCalledOnce();
    expect(purgeExpiredAuthRecordsMock).toHaveBeenCalledWith({ now });
    expect(kv.store.get(retentionKey)).toBe(now.toISOString());
  });

  test("cron dispatches persisted jobs at the scheduled time", async () => {
    const now = new Date("2026-05-29T10:00:00.000Z");
    dispatchScheduledJobsToQueueMock.mockResolvedValue(2);
    await expect(runCron({ now }).result).resolves.toBe(2);
    expect(dispatchScheduledJobsToQueueMock).toHaveBeenCalledWith({ now });
  });

  test("cron recovers existing promotion promises with new admissions and collection disabled", async () => {
    stubBillingConfigured(false);
    vi.stubEnv("FEATURE_PROMOTION_ADMISSIONS_ENABLED", "false");
    const now = new Date("2026-05-29T10:00:00.000Z");

    await runCron({ now }).result;

    expect(recoverPromotionOnboardingMock).toHaveBeenCalledWith({ now });
    expect(recoverPromotionRewardsMock).toHaveBeenCalledWith({ now });
    expect(recoverReferralPaymentsMock).toHaveBeenCalledWith({ now });
    for (const task of ["promotion_onboarding_recovery", "promotion_reward_recovery", "promotion_payment_recovery"]) {
      expect(maintenanceSpan(task)?.attributes[OUTCOME_ATTRIBUTE]).toBe("ok");
    }
  });

  test.each([
    { task: "promotion_onboarding_recovery", rejected: recoverPromotionOnboardingMock, sibling: recoverPromotionRewardsMock },
    { task: "promotion_reward_recovery", rejected: recoverPromotionRewardsMock, sibling: recoverReferralPaymentsMock },
    { task: "promotion_payment_recovery", rejected: recoverReferralPaymentsMock, sibling: recoverPromotionOnboardingMock },
  ])("cron settles sibling recovery after $task fails", async ({ task, rejected, sibling }) => {
    stubBillingConfigured(false);
    const error = new Error("fixture promotion recovery failure");
    rejected.mockRejectedValueOnce(error);
    const siblingSettled = trackSettlement(sibling);
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    dispatchScheduledJobsToQueueMock.mockResolvedValueOnce(2);

    await expect(runCron({ now: new Date("2026-05-29T10:00:00.000Z") }).result).resolves.toBe(2);

    expect(siblingSettled()).toBe(true);
    expect(recoverPromotionOnboardingMock).toHaveBeenCalledTimes(1);
    expect(recoverPromotionRewardsMock).toHaveBeenCalledTimes(1);
    expect(recoverReferralPaymentsMock).toHaveBeenCalledTimes(1);
    expect(maintenanceSpan(task)?.attributes[OUTCOME_ATTRIBUTE]).toBe("failed");
    expect(maintenanceSpan(task)?.exceptions).toEqual([error]);
    expect(recoverEmailWorkMock).toHaveBeenCalledTimes(1);
    errorLog.mockRestore();
  });

  test("cron runs every OAuth maintenance sweep", async () => {
    stubBillingConfigured(false);
    const now = new Date("2026-05-29T10:00:00.000Z");
    dispatchScheduledJobsToQueueMock.mockResolvedValue(2);

    const { result } = runCron({ now });

    await expect(result).resolves.toBe(2);
    expect(pruneExpiredUnverifiedCimdOAuthAppsMock).toHaveBeenCalledWith({ now });
    expect(purgeExpiredOAuthDataMock).toHaveBeenCalledWith({ now });
    expect(renewVerifiedOAuthClientsMock).toHaveBeenCalledWith({ now });
    expect(dispatchScheduledJobsToQueueMock).toHaveBeenCalledWith({ now });
    expect(settleStaleTrialReservationsMock).not.toHaveBeenCalled();
  });

  // The 5-minute tick exists for queue dispatch and trial recovery. OAuth sweeps cost two KV list
  // operations per call and have day-wide deadlines, so a tick inside the interval must skip them.
  test("cron skips the OAuth sweeps until the interval has elapsed", async () => {
    stubBillingConfigured(true);
    const now = new Date("2026-05-29T10:35:00.000Z");
    const lastRunAt = new Date(now.getTime() - (OAUTH_MAINTENANCE_INTERVAL_MINUTES - 5) * 60_000);
    dispatchScheduledJobsToQueueMock.mockResolvedValue(0);

    const { kv, result } = runCron({ now, kv: createPacingKV(lastRunAt) });

    await expect(result).resolves.toBe(0);

    expect(pruneExpiredUnverifiedCimdOAuthAppsMock).not.toHaveBeenCalled();
    expect(purgeExpiredOAuthDataMock).not.toHaveBeenCalled();
    expect(renewVerifiedOAuthClientsMock).not.toHaveBeenCalled();
    // A skipped run must leave the stamp alone, or the interval would restart on every tick.
    expect(kv.store.get(OAUTH_PACING_KEY)).toBe(lastRunAt.toISOString());
    // Queue dispatch and trial recovery keep the full 5-minute cadence.
    expect(settleStaleTrialReservationsMock).toHaveBeenCalledWith({ now });
  });

  test("cron runs the OAuth sweeps once the interval has elapsed", async () => {
    stubBillingConfigured(false);
    const now = new Date("2026-05-29T10:35:00.000Z");
    const lastRunAt = new Date(now.getTime() - OAUTH_MAINTENANCE_INTERVAL_MINUTES * 60_000);
    dispatchScheduledJobsToQueueMock.mockResolvedValue(0);

    const { kv, result } = runCron({ now, kv: createPacingKV(lastRunAt) });

    await expect(result).resolves.toBe(0);

    expect(purgeExpiredOAuthDataMock).toHaveBeenCalledWith({ now });
    // The stamp advances to this run, which is what moves the next one a full interval out.
    expect(kv.store.get(OAUTH_PACING_KEY)).toBe(now.toISOString());
  });

  // Claimed before the work, so a sweep that throws cannot let the next tick start it again.
  test("cron stamps the run before the sweeps it paces", async () => {
    stubBillingConfigured(false);
    const now = new Date("2026-05-29T10:00:00.000Z");
    dispatchScheduledJobsToQueueMock.mockResolvedValue(0);
    let stampedBeforeSweep: string | undefined;
    const kv = createPacingKV();
    purgeExpiredOAuthDataMock.mockImplementationOnce(async () => {
      stampedBeforeSweep = kv.store.get(OAUTH_PACING_KEY);
    });

    await expect(runCron({ now, kv }).result).resolves.toBe(0);

    expect(stampedBeforeSweep).toBe(now.toISOString());
  });

  test.each([
    {
      failing: pruneExpiredUnverifiedCimdOAuthAppsMock,
      surviving: purgeExpiredOAuthDataMock,
      name: "CIMD pruning",
    },
    { failing: purgeExpiredOAuthDataMock, surviving: renewVerifiedOAuthClientsMock, name: "purge" },
    { failing: renewVerifiedOAuthClientsMock, surviving: purgeExpiredOAuthDataMock, name: "renewal" },
  ])("cron waits for a sibling OAuth sweep to settle when the $name sweep fails", async ({
    failing,
    surviving,
  }) => {
    stubBillingConfigured(false);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const now = new Date("2026-05-29T10:00:00.000Z");
    const failure = new Error("oauth kv unavailable");
    dispatchScheduledJobsToQueueMock.mockResolvedValue(2);
    failing.mockRejectedValueOnce(failure);
    const survived = trackSettlement(surviving);

    const { result } = runCron({ now });

    await expect(result).resolves.toBe(2);
    // Called is not enough: `waitUntil` tracks only the cron promise, so a sibling still in flight
    // when it resolves is a sibling the isolate can be torn down under.
    expect(survived()).toBe(true);
    expect(dispatchScheduledJobsToQueueMock).toHaveBeenCalledWith({ now });
    expect(consoleError).toHaveBeenCalledWith(expect.any(String), failure);
    consoleError.mockRestore();
  });

  test("cron settles stale trial reservations only when billing is configured", async () => {
    stubBillingConfigured(true);
    const now = new Date("2026-05-29T10:00:00.000Z");
    dispatchScheduledJobsToQueueMock.mockResolvedValue(0);

    await expect(runCron({ now }).result).resolves.toBe(0);

    expect(settleStaleTrialReservationsMock).toHaveBeenCalledWith({ now });
    expect(purgeExpiredOAuthDataMock).toHaveBeenCalledWith({ now });
  });

  test("a failing billing sweep still lets every OAuth sweep settle", async () => {
    stubBillingConfigured(true);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const now = new Date("2026-05-29T10:00:00.000Z");
    const failure = new Error("stripe unavailable");
    dispatchScheduledJobsToQueueMock.mockResolvedValue(1);
    settleStaleTrialReservationsMock.mockRejectedValueOnce(failure);
    const cimdPruned = trackSettlement(pruneExpiredUnverifiedCimdOAuthAppsMock);
    const purged = trackSettlement(purgeExpiredOAuthDataMock);
    const renewed = trackSettlement(renewVerifiedOAuthClientsMock);

    await expect(runCron({ now }).result).resolves.toBe(1);

    expect(cimdPruned()).toBe(true);
    expect(purged()).toBe(true);
    expect(renewed()).toBe(true);
    expect(consoleError).toHaveBeenCalledWith(expect.any(String), failure);
    consoleError.mockRestore();
  });

  test("a failing OAuth sweep still lets the billing sweep settle", async () => {
    stubBillingConfigured(true);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const now = new Date("2026-05-29T10:00:00.000Z");
    const failure = new Error("oauth kv unavailable");
    dispatchScheduledJobsToQueueMock.mockResolvedValue(1);
    purgeExpiredOAuthDataMock.mockRejectedValueOnce(failure);
    const settledTrials = trackSettlement(settleStaleTrialReservationsMock);

    await expect(runCron({ now }).result).resolves.toBe(1);

    expect(settledTrials()).toBe(true);
    expect(consoleError).toHaveBeenCalledWith(expect.any(String), failure);
    consoleError.mockRestore();
  });

  test("queue retries a message scheduled for the future", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-29T10:00:00.000Z"));
    const message = createMessage({
      runAt: new Date("2026-05-29T10:00:30.000Z"),
    });

    await handleSchedulerQueue({
      messages: [message],
    });

    expect(message.retry).toHaveBeenCalledWith({ delaySeconds: 30 });
    expect(message.ack).not.toHaveBeenCalled();
    expect(runScheduledJobMock).not.toHaveBeenCalled();
  });

  test("queue runs and acknowledges a due message", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-29T10:00:00.000Z"));
    const message = createMessage({
      runAt: new Date("2026-05-29T10:00:00.000Z"),
    });

    await handleSchedulerQueue({
      messages: [message],
    });

    expect(runScheduledJobMock).toHaveBeenCalledWith({ ...message.body, queueMessageId: message.id });
    expect(message.ack).toHaveBeenCalledOnce();
    expect(message.retry).not.toHaveBeenCalled();
  });

  test("queue retries a failed due message with a linear backoff", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-29T10:00:00.000Z"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const message = createMessage({
      attempts: 3,
      runAt: new Date("2026-05-29T09:59:59.000Z"),
    });
    runScheduledJobMock.mockRejectedValueOnce(new Error("database unavailable"));

    await handleSchedulerQueue({
      messages: [message],
    });

    expect(message.ack).not.toHaveBeenCalled();
    expect(message.retry).toHaveBeenCalledWith({ delaySeconds: 90 });
    expect(consoleError).toHaveBeenCalledWith("Scheduled job failed", expect.objectContaining({
      attempts: 3,
      messageId: "message-1",
      type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY,
    }));
    consoleError.mockRestore();
  });

  describe("spans", () => {
    test("a deferred message records its job type, attempts, and outcome", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-05-29T10:00:00.000Z"));
      const message = createMessage({ attempts: 2, runAt: new Date("2026-05-29T10:00:30.000Z") });

      await handleSchedulerQueue({ messages: [message] });

      expect(spansNamed(JOB_SPAN_NAME)).toEqual([expect.objectContaining({
        attributes: {
          "app.scheduler.job_type": message.body.type,
          "app.scheduler.attempts": 2,
          [OUTCOME_ATTRIBUTE]: "deferred",
        },
      })]);
    });

    test("an acknowledged email job records its template", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-05-29T10:00:00.000Z"));
      const message = createMessage({
        body: {
          type: SCHEDULED_JOB_TYPES.EMAIL_SEND,
          payload: {
            to: "person@example.com",
            template: EMAIL_TEMPLATE_TYPES.PASSWORD_RESET,
            locale: "en",
            data: { resetToken: "token", username: "person" },
          },
        },
        runAt: new Date("2026-05-29T10:00:00.000Z"),
      });

      await handleSchedulerQueue({ messages: [message] });

      const [span] = spansNamed(JOB_SPAN_NAME);
      expect(span?.attributes).toMatchObject({
        "app.scheduler.job_type": SCHEDULED_JOB_TYPES.EMAIL_SEND,
        "app.scheduler.email_template": EMAIL_TEMPLATE_TYPES.PASSWORD_RESET,
        [OUTCOME_ATTRIBUTE]: "acked",
      });
      // Only code identifiers: nothing from the payload a person wrote or owns.
      expect(JSON.stringify(span?.attributes)).not.toContain("person");
    });

    test("an unknown job type collapses to one value instead of the raw string", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-05-29T10:00:00.000Z"));
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
      runScheduledJobMock.mockRejectedValueOnce(new Error("Unknown scheduled job type"));
      const message = createMessage({
        body: { type: "made-up-type", payload: null } as unknown as Omit<ScheduledQueueMessage, "runAt">,
        runAt: new Date("2026-05-29T10:00:00.000Z"),
      });

      await handleSchedulerQueue({ messages: [message] });

      expect(spansNamed(JOB_SPAN_NAME)[0]?.attributes["app.scheduler.job_type"]).toBe("unknown");
      consoleError.mockRestore();
    });

    test("a failed job records the exception and the retried outcome", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-05-29T10:00:00.000Z"));
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const failure = new Error("database unavailable");
      runScheduledJobMock.mockRejectedValueOnce(failure);
      const message = createMessage({ runAt: new Date("2026-05-29T09:59:59.000Z") });

      await handleSchedulerQueue({ messages: [message] });

      const [span] = spansNamed(JOB_SPAN_NAME);
      expect(span?.attributes[OUTCOME_ATTRIBUTE]).toBe("retried");
      expect(span?.attributes["app.scheduler.dlq_imminent"]).toBeUndefined();
      expect(span?.exceptions).toEqual([failure]);
      expect(message.retry).toHaveBeenCalledOnce();
      consoleError.mockRestore();
    });

    test("a failed job on the final retry attempt (attempts > maxRetries) marks dlq_imminent on the span and logs DLQ routing", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-05-29T10:00:00.000Z"));
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const failure = new Error("persistent downstream failure");
      runScheduledJobMock.mockRejectedValueOnce(failure);
      const fifthAttempt = createMessage({ attempts: 5, runAt: new Date("2026-05-29T09:59:59.000Z") });
      await handleSchedulerQueue({ messages: [fifthAttempt] });
      expect(spansNamed(JOB_SPAN_NAME)[0]?.attributes["app.scheduler.dlq_imminent"]).toBeUndefined();

      recordedSpans.length = 0;
      runScheduledJobMock.mockRejectedValueOnce(failure);
      const finalAttempt = createMessage({ attempts: 6, runAt: new Date("2026-05-29T09:59:59.000Z") });

      await handleSchedulerQueue({ messages: [finalAttempt] });

      const [span] = spansNamed(JOB_SPAN_NAME);
      expect(span?.attributes["app.scheduler.dlq_imminent"]).toBe(true);
      expect(span?.attributes[OUTCOME_ATTRIBUTE]).toBe("retried");
      expect(span?.exceptions).toEqual([failure]);
      expect(consoleError).toHaveBeenCalledWith("Scheduled job reached max retries and will route to DLQ", {
        error: failure,
        messageId: "message-1",
        type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY,
        attempts: 6,
        maxRetries: 5,
      });
      consoleError.mockRestore();
    });

    test("a malformed message with a null body retries without aborting the rest of the batch", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-05-29T10:00:00.000Z"));
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const malformed = createMessage({ runAt: new Date("2026-05-29T10:00:00.000Z") });
      Object.assign(malformed, { body: null });
      const valid = createMessage({ runAt: new Date("2026-05-29T10:00:00.000Z") });

      await handleSchedulerQueue({ messages: [malformed, valid] });

      expect(malformed.retry).toHaveBeenCalledOnce();
      expect(valid.ack).toHaveBeenCalledOnce();
      expect(runScheduledJobMock).toHaveBeenCalledOnce();
      consoleError.mockRestore();
    });

    test("a failing scheduled job dispatch does not prevent maintenance sweeps from running", async () => {
      stubBillingConfigured(true);
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const now = new Date("2026-05-29T10:00:00.000Z");
      const failure = new Error("queue outage");
      dispatchScheduledJobsToQueueMock.mockRejectedValueOnce(failure);

      await expect(runCron({ now }).result).resolves.toBe(0);

      expect(maintenanceSpan("scheduled_job_dispatch")?.attributes[OUTCOME_ATTRIBUTE]).toBe("failed");
      expect(maintenanceSpan("scheduled_job_dispatch")?.exceptions).toEqual([failure]);
      expect(settleStaleTrialReservationsMock).toHaveBeenCalledWith({ now });
      expect(recoverEmailWorkMock).toHaveBeenCalledWith({ now });
      expect(purgeExpiredOAuthDataMock).toHaveBeenCalledWith({ now });
      consoleError.mockRestore();
    });

    test("each message in a batch gets its own span", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-05-29T10:00:00.000Z"));
      const due = createMessage({ runAt: new Date("2026-05-29T10:00:00.000Z") });
      const later = createMessage({ runAt: new Date("2026-05-29T10:05:00.000Z") });

      await handleSchedulerQueue({ messages: [due, later] });

      expect(spansNamed(JOB_SPAN_NAME).map((span) => span.attributes[OUTCOME_ATTRIBUTE])).toEqual([
        "acked",
        "deferred",
      ]);
    });

    test("a claimed paced run records dispatched for the claim and ok for each sweep", async () => {
      stubBillingConfigured(false);
      dispatchScheduledJobsToQueueMock.mockResolvedValue(0);

      await runCron({ now: new Date("2026-05-29T10:00:00.000Z") }).result;

      expect(maintenanceSpan("oauth_maintenance")?.attributes[OUTCOME_ATTRIBUTE]).toBe("dispatched");
      for (const task of [
        "oauth_expired_cimd_prune",
        "oauth_expired_data_purge",
        "oauth_verified_client_renewal",
      ]) {
        expect(maintenanceSpan(task)?.attributes[OUTCOME_ATTRIBUTE]).toBe("ok");
      }
      expect(maintenanceSpan("trial_reservation_recovery")).toBeUndefined();
    });

    test("a paced run another tick holds records skipped_not_claimed", async () => {
      stubBillingConfigured(true);
      const now = new Date("2026-05-29T10:35:00.000Z");
      dispatchScheduledJobsToQueueMock.mockResolvedValue(0);

      await runCron({ now, kv: createPacingKV(new Date(now.getTime() - 60_000)) }).result;

      expect(maintenanceSpan("oauth_maintenance")?.attributes[OUTCOME_ATTRIBUTE]).toBe(
        "skipped_not_claimed",
      );
      expect(maintenanceSpan("oauth_expired_data_purge")).toBeUndefined();
      expect(maintenanceSpan("trial_reservation_recovery")?.attributes[OUTCOME_ATTRIBUTE]).toBe("ok");
    });

    test("a failing sweep records the exception and failed on its own span, not on the claim", async () => {
      stubBillingConfigured(false);
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const failure = new Error("oauth kv unavailable");
      dispatchScheduledJobsToQueueMock.mockResolvedValue(0);
      purgeExpiredOAuthDataMock.mockRejectedValueOnce(failure);

      await runCron({ now: new Date("2026-05-29T10:00:00.000Z") }).result;

      const failed = maintenanceSpan("oauth_expired_data_purge");
      expect(failed?.attributes[OUTCOME_ATTRIBUTE]).toBe("failed");
      expect(failed?.exceptions).toEqual([failure]);
      expect(maintenanceSpan("oauth_maintenance")?.attributes[OUTCOME_ATTRIBUTE]).toBe("dispatched");
      expect(maintenanceSpan("oauth_maintenance")?.exceptions).toEqual([]);
      expect(consoleError).toHaveBeenCalledWith(
        "handleSchedulerCron: OAuth expired data purge failed",
        failure,
      );
      consoleError.mockRestore();
    });
  });
});
