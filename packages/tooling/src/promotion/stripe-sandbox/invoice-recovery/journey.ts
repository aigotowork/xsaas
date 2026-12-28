/** @aiPurpose Compose one real third-invoice failure/recovery using the original P2 runner and local authority. */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type Stripe from "stripe";
import { planSandboxInvoiceRecovery, assertSandboxRecoveryPlan, type SandboxRecoveryExperiment, type SandboxRecoveryPlan } from "./plan";
import { prepareSandboxThirdInvoice, advanceSandboxThirdClock, readSandboxThirdInvoice, recoverSandboxThirdInvoice, cleanupSandboxThirdInvoice } from "./provider";
import { assertSandboxThirdInvoice } from "./evidence";
import type { SandboxThirdInvoiceEvidence } from "./evidence";
import { assertSandboxNativeInvoiceRecovery } from "./native-evidence";
import { replaySandboxInvoiceEvents } from "./replay";
import { assertSandboxNativeRenewal, assertSandboxInvoiceEvent, type SandboxRenewalProviderEvidence } from "../subscription-renewal/evidence";
import { signSandboxRenewalEnvelope, type SandboxOverlayAuthority } from "../subscription-renewal/overlay";
import type { SandboxNativeRenewalInput } from "../subscription-renewal/native-clock";
import type { SandboxNativeRecoveryInput } from "./native";
import type { ReferralSandboxEvidence } from "../referral-payments/evidence";

/** @aiUsage Invoke only after accepted original P2 provider/native/listener checks; the parent supplies a bounded poller. */
export async function runSandboxInvoiceRecovery({ stripe, original, accepted, baseline, experiment, authority, directory, baseUrl,
  secret, waitFor, verifyOriginalDelivery }: {
  stripe: Stripe; original: SandboxNativeRenewalInput; accepted: SandboxRenewalProviderEvidence; baseline: ReferralSandboxEvidence;
  experiment: SandboxRecoveryExperiment; authority: SandboxOverlayAuthority; directory: string; baseUrl: URL; secret: string;
  waitFor: (operation: () => Promise<boolean>) => Promise<void>; verifyOriginalDelivery: (eventId: string) => Promise<unknown>;
}) {
  const { scope } = original;
  check(authority.runId === scope.runId && authority.accountId === scope.accountId
    && ["127.0.0.1", "localhost", "[::1]"].includes(baseUrl.hostname), "activation");
  assertSandboxNativeRenewal({ scope, provider: accepted, evidence: baseline });
  let plan: SandboxRecoveryPlan;
  const planPath = join(directory, "p3-plan.json");
  try {
    plan = JSON.parse(await readFile(planPath, "utf8"));
    assertSandboxRecoveryPlan({ plan, scope, accepted });
    check(plan.experiment === experiment, "experiment_changed");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
    plan = planSandboxInvoiceRecovery({ scope, accepted, experiment, preparedAt: Date.now() });
    await writeFile(planPath, JSON.stringify(plan) + "\n", { flag: "wx", mode: 0o600 });
  }
  const input = { stripe, plan, accepted, directory };
  let failure: unknown;
  let outcome: unknown;
  try {
    await prepareSandboxThirdInvoice(input);
    await waitFor(async () => (await advanceSandboxThirdClock({ input, purpose: "boundary" })).status === "ready");
    let third = await readSandboxThirdInvoice(input);
    if (third.invoice.status === "draft") {
      await waitFor(async () => (await advanceSandboxThirdClock({ input, purpose: "finalization" })).status === "ready");
    }
    const alreadyPaid = third.invoice.status === "paid";
    const failureObservation = await readOriginalFailure({ input, third, alreadyPaid, waitFor });
    third = failureObservation.third;
    const failed = failureObservation.failed;
    const originalIntentId = failed.attemptIntent!.id;
    const { failedEvent, companion, failureEvents } = selectFailureEvents({ scope, experiment, failed });
    const deliveries = [];
    for (const event of failureEvents) {
      deliveries.push({ eventId: event.id, delivery: await verifyOriginalDelivery(event.id) });
    }
    const callNative = async (stage: SandboxNativeRecoveryInput["stage"]) => {
      const requestInput: SandboxNativeRecoveryInput = { kind: "invoice_recovery", original, plan, thirdInvoiceId: third.invoice.id, stage };
      const response = await fetch(new URL("/__promotion_sandbox_renewal", baseUrl), { method: "POST", redirect: "error",
        headers: { "content-type": "application/json" }, body: await signSandboxRenewalEnvelope({ input: requestInput, authority }) });
      check(response.status === 200, "native_fixture_refused");
      const native: { checkpoint: ReferralSandboxEvidence; duplicate: ReferralSandboxEvidence } = await response.json();
      assertSandboxNativeInvoiceRecovery({ plan, accepted, baseline, provider: third, evidence: native.checkpoint, stage });
      assertSandboxNativeInvoiceRecovery({ plan, accepted, baseline, provider: third, evidence: native.duplicate, stage, prior: native.checkpoint });
      return native;
    };
    if (!alreadyPaid) {
      const unsettled = await callNative("unsettled");
      const failedReplays = await replaySandboxInvoiceEvents({ stripe, plan, invoiceId: third.invoice.id,
        events: [...failureEvents, ...failureEvents], baseUrl, secret });
      const afterFailureReplay = await callNative("unsettled");
      await retain({ path: join(directory, "p3-native-failure.json"), value: { unsettled, afterFailureReplay, failedReplays, deliveries } });
    } else {
      await verifyRetainedFailure({ directory, plan, accepted, baseline, failed });
    }
    await recoverSandboxThirdInvoice(input);
    await waitFor(async () => {
      third = await readSandboxThirdInvoice(input);
      assertSandboxThirdInvoice({ plan, accepted, evidence: third, state: "paid" });
      check(third.attemptIntent?.id === originalIntentId, "same_invoice_intent_changed");
      return true;
    });
    const paidEvent = third.events.find((event) => event.type === "invoice.paid");
    check(paidEvent, "paid_event");
    deliveries.push({ eventId: paidEvent.id, delivery: await verifyOriginalDelivery(paidEvent.id) });
    if (third.clock.frozen_time <= third.invoice.status_transitions.paid_at!) {
      await waitFor(async () => (await advanceSandboxThirdClock({ input, purpose: "history" })).status === "ready");
      third = await readSandboxThirdInvoice(input);
    }
    const paid = await callNative("paid");
    const replays = await replaySandboxInvoiceEvents({ stripe, plan, invoiceId: third.invoice.id,
      events: companion.length > 0 ? [paidEvent, ...failureEvents, paidEvent] : [paidEvent, failedEvent, paidEvent, failedEvent], baseUrl, secret });
    const observed = await recoverSandboxThirdInvoice(input);
    check(observed.invoice.id === third.invoice.id, "recovery_changed_invoice");
    third = observed;
    const duplicate = await callNative("paid");
    assertSandboxNativeInvoiceRecovery({ plan, accepted, baseline, provider: third, evidence: duplicate.duplicate,
      stage: "paid", prior: paid.checkpoint });
    outcome = { plan, third, paid, duplicate, deliveries, replays, observation: "provider_clock_native_invoice_recovery",
      completedScaChallenge: false, wallClockSchedulerAccepted: false };
    await retain({ path: join(directory, "p3-recovered.json"), value: outcome });
  } catch (error) {
    failure = error;
  }
  try {
    const cleanup = await cleanupSandboxThirdInvoice(input);
    await retain({ path: join(directory, "p3-provider-cleanup.json"), value: cleanup });
  } catch (error) {
    await retain({ path: join(directory, "p3-provider-cleanup.json"), value: { completed: false, code: "owned_cleanup_requires_review",
      clockId: plan.clockId, clockCleanup: "retained_until_automatic_expiry" } });
    failure = failure ? new AggregateError([failure, error], "sandbox_invoice_recovery_and_cleanup_failed") : error;
  }
  if (failure) {
    throw failure;
  }
  return outcome;
}

async function verifyRetainedFailure({ directory, plan, accepted, baseline, failed }: {
  directory: string; plan: SandboxRecoveryPlan; accepted: SandboxRenewalProviderEvidence;
  baseline: ReferralSandboxEvidence; failed: SandboxThirdInvoiceEvidence;
}) {
  const retained: { unsettled: { checkpoint: ReferralSandboxEvidence }; afterFailureReplay: { checkpoint: ReferralSandboxEvidence } } =
    JSON.parse(await readFile(join(directory, "p3-native-failure.json"), "utf8"));
  for (const checkpoint of [retained.unsettled.checkpoint, retained.afterFailureReplay.checkpoint]) {
    assertSandboxNativeInvoiceRecovery({ plan, accepted, baseline, provider: failed, evidence: checkpoint, stage: "unsettled" });
  }
}

function selectFailureEvents({ scope, experiment, failed }: {
  scope: SandboxRecoveryPlan["scope"]; experiment: SandboxRecoveryExperiment; failed: SandboxThirdInvoiceEvidence;
}) {
  const failedEvent = failed.events.find((event) => event.type === (experiment === "decline" ? "invoice.payment_failed" : "invoice.payment_action_required"));
  check(failedEvent, "failure_event");
  const companion = experiment === "authentication" ? failed.events.filter((event) => event.type === "invoice.payment_failed") : [];
  check(companion.length <= 1 && (experiment !== "authentication"
    || failed.events.filter((event) => event.type === "invoice.payment_action_required").length === 1), "auth_failure_population");
  for (const event of companion) {
    assertSandboxInvoiceEvent({ scope, event, invoice: failed.invoice, expectedType: "invoice.payment_failed",
      wallObservedAtSeconds: failed.wallObservedAtSeconds });
  }
  const failureEvents = [...companion, failedEvent];
  check(new Set(failureEvents.map((event) => event.id)).size === failureEvents.length, "auth_failure_population");
  return { failedEvent, companion, failureEvents };
}

async function readOriginalFailure({ input, third, alreadyPaid, waitFor }: {
  input: Parameters<typeof prepareSandboxThirdInvoice>[0]; third: SandboxThirdInvoiceEvidence; alreadyPaid: boolean;
  waitFor: (operation: () => Promise<boolean>) => Promise<void>;
}) {
  const { plan, accepted, directory } = input;
  let failed: SandboxThirdInvoiceEvidence;
  if (alreadyPaid) {
    failed = JSON.parse(await readFile(join(directory, "p3-original-failure.json"), "utf8"));
    check(failed.invoice.id === third.invoice.id, "saved_failure_invoice_changed");
    assertSandboxThirdInvoice({ plan, accepted, evidence: failed, state: "unsettled" });
  } else {
    await waitFor(async () => {
      third = await readSandboxThirdInvoice(input);
      assertSandboxThirdInvoice({ plan, accepted, evidence: third, state: "unsettled" });
      return true;
    });
    failed = third;
    await retain({ path: join(directory, "p3-original-failure.json"), value: failed });
  }
  return { failed, third };
}

async function retain({ path, value }: { path: string; value: unknown }) {
  await writeFile(path, JSON.stringify(value, (key, item) => ["client_secret", "confirmation_secret"].includes(key) ? undefined : item) + "\n", { mode: 0o600 });
}

function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("sandbox_invoice_recovery_journey:" + code);
  }
}
