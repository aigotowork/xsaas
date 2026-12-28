/** @aiPurpose Preserve original N=2 rewards and financial rows across third-invoice failure, recovery and replay. */
import { canonical, targetFields } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { mergePaymentSnapshots } from "@xsaas/saas-server/modules/billing/commerce/facts/summary.ts";
import { normalizeInvoicePayment } from "@xsaas/saas-server/modules/billing/commerce/facts/normalize.ts";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import { selectReferralPayment } from "@xsaas/saas-server/modules/promotion/referral-payments/policy.ts";
import type { ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import type { ReferralSandboxEvidence, ReferralSandboxRow } from "../referral-payments/evidence";
import { assertSandboxNativeRenewal, assertSandboxInvoiceEvent, sandboxInvoiceIdentity, type SandboxRenewalProviderEvidence } from "../subscription-renewal/evidence";
import { assertSandboxThirdInvoice, type SandboxThirdInvoiceEvidence } from "./evidence";
import type { SandboxRecoveryPlan } from "./plan";

const PRESERVED = ["registrations", "enrollments", "revisions", "pins", "claims", "rewards", "sources", "fulfillments", "grants", "buckets", "ledger"] as const;

/** @aiUsage Pass the accepted original P2 checkpoint; its two-invoice proof is checked intact before comparing new native rows. */
export function assertSandboxNativeInvoiceRecovery({ plan, accepted, baseline, provider, evidence, stage, prior }: {
  plan: SandboxRecoveryPlan; accepted: SandboxRenewalProviderEvidence; baseline: ReferralSandboxEvidence;
  provider: SandboxThirdInvoiceEvidence; evidence: ReferralSandboxEvidence; stage: "unsettled" | "paid"; prior?: ReferralSandboxEvidence;
}): void {
  const { scope } = plan;
  assertSandboxNativeRenewal({ scope, provider: accepted, evidence: baseline });
  assertSandboxThirdInvoice({ plan, accepted, evidence: provider, state: stage });
  check(canonical(evidence.scope) === canonical(baseline.scope), "native_scope");
  for (const collection of PRESERVED) {
    check(stable(evidence.records[collection]) === stable(baseline.records[collection]), "original_changed:" + collection);
  }
  const originalIds = [scope.firstInvoiceId, plan.secondInvoiceId];
  const thirdId = sandboxInvoiceIdentity({ scope, invoiceId: provider.invoice.id });
  const originals = originalIds.map((invoiceId) => {
    const paymentId = sandboxInvoiceIdentity({ scope, invoiceId });
    const before = payment({ evidence: baseline, paymentId });
    const after = payment({ evidence, paymentId });
    for (const field of ["paymentId", "invoiceId", "customerId", "subscriptionId", "purchaseId", "paidAt", "state", "currency", "totalMinor", "cashPaidMinor",
      "eligibleCashMinor", "eligibleRefundedMinor", "checkoutSessionId"] as const) {
      check(canonical(before[field]) === canonical(after[field]), "original_payment_changed:" + field);
    }
    return after;
  });
  for (const invoiceId of originalIds) {
    check(stable(evidence.records.paymentFacts.filter((row) => decode<ReferralSandboxRow>(row.fact).invoiceId === invoiceId))
      === stable(baseline.records.paymentFacts.filter((row) => decode<ReferralSandboxRow>(row.fact).invoiceId === invoiceId)), "original_coverage_changed");
  }
  for (const row of baseline.records.referralPayments) {
    const receipt = decode<ReferralPaymentReceipt>(row.receipt);
    const current = one(evidence.records.referralPayments.filter((item) => item.canonicalPaymentId === receipt.canonicalPaymentId));
    const latest = decode<ReferralPaymentReceipt>(current.receipt);
    for (const field of ["identity", "enrollment", "canonicalPaymentId", "originalAward", "rewardId", "cumulativeRevokeQuantity", "createdAt"] as const) {
      check(canonical(latest[field]) === canonical(receipt[field]), "original_receipt_changed:" + field);
    }
  }
  assertThirdNative({ plan, accepted, baseline, provider, evidence, stage, originals, thirdId });
  assertNativeEventStream({ plan, baseline, provider, evidence, stage });
  if (prior) {
    for (const collection of [...PRESERVED, "events"] as const) {
      check(stable(evidence.records[collection]) === stable(prior.records[collection]), "replay_changed:" + collection);
    }
    assertPaymentFactReplay({ evidence, prior, thirdInvoiceId: provider.invoice.id });
  }
}

function assertThirdNative({ plan, accepted, baseline, provider, evidence, stage, originals, thirdId }: NativeInput) {
  const third = payment({ evidence, paymentId: thirdId });
  assertThirdIdentity({ plan, provider, stage, third });
  const snapshots = evidence.records.snapshots.filter((row) => row.paymentId === thirdId).map((row) => decode<TrustedPaymentSnapshot>(row.snapshot));
  check(evidence.records.snapshots.every((row) => decode<TrustedPaymentSnapshot>(row.snapshot).invoiceId !== provider.invoice.id
    || row.paymentId === thirdId && decode<TrustedPaymentSnapshot>(row.snapshot).paymentId === thirdId), "third_observation_identity");
  const eventTypes = stage === "paid" ? ["invoice.paid"] : [plan.experiment === "decline" ? "invoice.payment_failed" : "invoice.payment_action_required"];
  const originalEvents = provider.events.filter((event) => eventTypes.includes(event.type));
  check(originalEvents.some((event) => snapshots.some((snapshot) => snapshot.eventId === event.id)), "original_event_snapshot_join");
  const thirdFacts = evidence.records.paymentFacts.filter((row) => decode<ReferralSandboxRow>(row.fact).invoiceId === provider.invoice.id);
  const coverages = new Set(evidence.records.paymentFacts.filter((row) => row.status === "paid").map((row) => row.coverageKey));
  const thirdReceipts = evidence.records.referralPayments.filter((row) => row.canonicalPaymentId === thirdId);
  check(evidence.records.referralPayments.length === baseline.records.referralPayments.length + (stage === "paid" ? 1 : 0)
    && coverages.size === (stage === "paid" ? 3 : 2), "third_native_population");
  if (stage === "unsettled") {
    const attempts = snapshots.map((snapshot) => unsettledObservation({ plan, provider, snapshot }));
    check(third.state === mergePaymentSnapshots({ snapshots: attempts, complete: true })?.state && third.paidAt === null
      && third.eligibleCashMinor === null && third.eligibleRefundedMinor === null && thirdFacts.length === 0 && thirdReceipts.length === 0,
    "unsettled_native_side_effect");
    check(snapshots.every((snapshot) => snapshot.eligibleCashMinor === null && snapshot.eligibleRefundedMinor === null
      && snapshot.paidAt === null), "unsettled_raw_eligibility");
  } else {
    assertThirdPaid({ plan, accepted, provider, third, thirdFacts, originalEvents });
    assertThirdLimit({ plan, baseline, provider, evidence, originals, third, thirdId, thirdReceipts });
  }
}

function assertThirdIdentity({ plan: { scope }, provider, stage, third }: {
  plan: SandboxRecoveryPlan; provider: SandboxThirdInvoiceEvidence; stage: "unsettled" | "paid"; third: TrustedPaymentSnapshot;
}) {
  check(third.purchaseId === scope.purchaseId && third.customerId === scope.customerId && third.subscriptionId === scope.subscriptionId
    && third.invoiceId === provider.invoice.id && third.checkoutSessionId === null && third.buyerId === scope.buyerUserId
    && third.target.workspaceId === scope.buyerWorkspaceId && third.accountId === scope.accountId && third.mode === "test"
    && (stage === "paid" ? third.completeness === "complete" : third.completeness === "review"
      && third.reviewReasons.length === 1 && third.reviewReasons[0] === "monetary_amount_incomplete")
    && third.source === "native_checkout", "third_native_identity");
}

function unsettledObservation({ plan: { scope }, provider, snapshot }: {
  plan: SandboxRecoveryPlan; provider: SandboxThirdInvoiceEvidence; snapshot: TrustedPaymentSnapshot;
}) {
  const event = one(provider.events.filter((item) => item.id === snapshot.eventId));
  check(event.type === "invoice.payment_failed" || event.type === "invoice.payment_action_required", "unsettled_observation_event");
  assertSandboxInvoiceEvent({ scope, event, invoice: provider.invoice, expectedType: event.type,
    wallObservedAtSeconds: provider.wallObservedAtSeconds });
  check(Number.isSafeInteger(snapshot.observedAt) && snapshot.observedAt >= event.created * 1000, "unsettled_observation_time");
  const normalized = normalizeInvoicePayment({ scope: { provider: "stripe", accountId: scope.accountId, mode: "test" },
    owner: { source: "native_checkout", buyerId: scope.buyerUserId, target: { workspaceId: scope.buyerWorkspaceId },
      purchaseId: scope.purchaseId, productRefs: [scope.productRef], nativeLine: { productId: scope.productId, priceId: scope.priceId, quantity: 1 } },
    invoice: provider.invoice, lines: provider.lines, cash: provider.cash, complete: true,
    eventId: event.id, eventCreatedAt: event.created * 1000, observedAt: snapshot.observedAt,
    unsettledState: event.type === "invoice.payment_failed" ? "failed" : "pending" });
  check(canonical(snapshot) === canonical(normalized), "unsettled_observation_payload");
  return normalized;
}

function assertThirdPaid({ plan: { scope, boundary }, accepted, provider, third, thirdFacts, originalEvents }: {
  plan: SandboxRecoveryPlan; accepted: SandboxRenewalProviderEvidence; provider: SandboxThirdInvoiceEvidence; third: TrustedPaymentSnapshot;
  thirdFacts: readonly ReferralSandboxRow[]; originalEvents: SandboxThirdInvoiceEvidence["events"];
}) {
    check(third.state === "paid" && third.paidAt === provider.invoice.status_transitions.paid_at! * 1000
      && third.eligibleCashMinor === scope.amountMinor && third.cashPaidMinor === provider.cash.cashPaidMinor
      && third.currency === scope.currency.toUpperCase() && third.eligibleRefundedMinor === 0
      && third.paymentIntentIds.length === 1 && third.paymentIntentIds[0] === provider.cash.paymentIntentIds[0]
      && third.chargeIds.length === 1 && third.chargeIds[0] === provider.cash.chargeIds[0], "paid_native_cash");
    check(thirdFacts.length > 0 && thirdFacts.every((row) => row.status === "paid" && completedPaymentFact(row)
      && row.purchaseId === scope.purchaseId && row.objectId === provider.lines[0].id
      && row.coverageKey === JSON.stringify([provider.invoice.id, provider.lines[0].id])
      && row.coverageStart === boundary * 1000 && row.coverageEnd === provider.lines[0].period.end * 1000
      && row.anchor === accepted.origin.lines[0].period.start * 1000)
      && thirdFacts.some((row) => originalEvents.some((event) => event.id === row.eventId)), "third_original_coverage");
}

function assertPaymentFactReplay({ evidence, prior, thirdInvoiceId }: {
  evidence: ReferralSandboxEvidence; prior: ReferralSandboxEvidence; thirdInvoiceId: string;
}) {
  const rows = evidence.records.paymentFacts.map((row) => {
    if (decode<ReferralSandboxRow>(row.fact).invoiceId !== thirdInvoiceId) {
      return row;
    }
    check(typeof row.id === "string" && row.id.length > 0, "replay_payment_fact_identity");
    const original = one(prior.records.paymentFacts.filter((item) => item.id === row.id));
    check(completedPaymentFact(original) && Number(row.processedAt) >= Number(original.processedAt), "replay_payment_progress");
    // payments.ts:markProcessed refreshes completion time; replay must still compare every other column.
    return { ...row, processedAt: original.processedAt };
  });
  check(stable(rows) === stable(prior.records.paymentFacts), "replay_changed:paymentFacts");
}

function completedPaymentFact(row: ReferralSandboxRow) {
  return Number.isSafeInteger(row.createdAt) && Number(row.createdAt) >= 0 && Number.isSafeInteger(row.processedAt)
    && Number(row.processedAt) >= Number(row.createdAt) && row.nextAttemptAt === null;
}

function assertThirdLimit({ plan: { scope }, baseline, provider, evidence, originals, third, thirdId, thirdReceipts }: Omit<NativeInput, "stage" | "accepted"> & {
  third: TrustedPaymentSnapshot; thirdReceipts: readonly ReferralSandboxRow[];
}) {
    check(third.paidAt !== null, "third_paid_time");
    const paidAt = third.paidAt;
    const history = one(evidence.records.histories);
    check(history.stage === "complete" && history.reviewReason === null && history.cursor === null
      && Number(history.completeThrough) >= paidAt && originals.every((paid) => paid.paidAt! < paidAt), "third_complete_history");
    const receipt = decode<ReferralPaymentReceipt>(one(thirdReceipts).receipt);
    const enrollment = decode<ReferralPaymentReceipt>(baseline.records.referralPayments[0].receipt).enrollment;
    const decision = selectReferralPayment({ enrollment, canonicalPaymentId: thirdId, now: provider.clock.frozen_time * 1000,
      previous: evidence.records.referralPayments.map((row) => decode<ReferralPaymentReceipt>(row.receipt)),
      history: { complete: true, payments: [...originals, third].map((paid) => ({ provider: "stripe", accountId: scope.accountId, mode: "test",
        canonicalPaymentId: paid.paymentId, buyerUserId: scope.buyerUserId, workspaceId: scope.buyerWorkspaceId, productRefs: paid.productRefs,
        currency: paid.currency!.toLowerCase(), eligibleCashMinor: paid.eligibleCashMinor, refundedEligibleMinor: paid.eligibleRefundedMinor,
        hasDiscount: paid.discounts.length > 0 || paid.discountMinor! > 0, discountAllowsReferral: paid.discountAllowsReferral ?? null,
        paidAt: paid.paidAt, status: "paid", completeness: paid.completeness, evidenceId: canonical([paid.paymentId, paid.eventId]) })) } });
    check(decision.status === "ineligible" && decision.code === "payment_limit" && canonical(receipt.decision) === canonical(decision)
      && canonical(receipt.enrollment) === canonical(enrollment) && receipt.rewardId === null && receipt.originalAward === null
      && receipt.admissionAttempted === false && receipt.cumulativeRevokeQuantity === 0, "third_payment_limit");
}

function assertNativeEventStream({ plan, baseline, provider, evidence, stage }: {
  plan: SandboxRecoveryPlan; baseline: ReferralSandboxEvidence; provider: SandboxThirdInvoiceEvidence;
  evidence: ReferralSandboxEvidence; stage: "unsettled" | "paid";
}) {
  const before = eventIndex(baseline.records.events);
  const after = eventIndex(evidence.records.events);
  for (const [eventId, row] of before) {
    check(canonical(after.get(eventId)) === canonical(row), "original_changed:events");
  }
  const appended = evidence.records.events.filter((row) => !before.has(String(row.eventId)));
  const thirdFacts = evidence.records.paymentFacts.filter((row) => decode<ReferralSandboxRow>(row.fact).invoiceId === provider.invoice.id);
  check(evidence.records.paymentFacts.length === baseline.records.paymentFacts.length + thirdFacts.length, "unexpected_payment_fact");
  if (stage === "unsettled") {
    check(appended.length === 0, "unsettled_event_append");
    return;
  }
  check(appended.length === thirdFacts.length, "paid_event_fact_population");
  const maximum = Math.max(0, ...baseline.records.events.map((row) => Number(row.sequence)));
  const matched = new Set<string>();
  for (const row of thirdFacts) {
    const eventId = `payment:${canonical(["stripe", plan.scope.accountId, "test", row.eventId, row.objectId])}`;
    check(!before.has(eventId) && !matched.has(eventId), "paid_event_fact_identity");
    matched.add(eventId);
    const event = one(appended.filter((item) => item.eventId === eventId));
    check(Number(event.sequence) > maximum, "paid_event_sequence");
    assertPaidBillingEvent({ scope: plan.scope, provider, row, event });
  }
}

function assertPaidBillingEvent({ scope, provider, row, event }: {
  scope: SandboxRecoveryPlan["scope"]; provider: SandboxThirdInvoiceEvidence; row: ReferralSandboxRow; event: ReferralSandboxRow;
}) {
  const fact = decode<ReferralSandboxRow>(row.fact);
  const origin = one(provider.events.filter((item) => item.id === row.eventId && item.type === "invoice.paid"));
  assertPaidFactIdentity({ scope, provider, row, fact });
  check(fact.coverageKey === row.coverageKey && fact.coverageStart === row.coverageStart && fact.coverageEnd === row.coverageEnd
    && fact.anchor === row.anchor && fact.occurredAt === row.occurredAt && row.occurredAt === origin.created * 1000
    && Number.isSafeInteger(row.createdAt) && Number(row.createdAt) >= 0, "paid_event_fact_join");
  const expected = { sequence: event.sequence, eventId: event.eventId, schemaVersion: 1,
    ...targetFields({ workspaceId: scope.buyerWorkspaceId }), requestKey: `payment:${row.eventId}:${row.objectId}`, type: "payment.paid",
    operationId: null, grantId: null, actorKind: "provider", actorId: scope.accountId, reason: "paid",
    correlationId: scope.purchaseId, sourceKey: null, sourceId: scope.purchaseId, packageId: null, packageRevision: null,
    meterId: null, meterRevision: null, fulfillmentId: null,
    change: { kind: "payment", action: "paid", productRef: scope.productRef, coverageStart: row.coverageStart, coverageEnd: row.coverageEnd },
    occurredAt: row.occurredAt, createdAt: row.createdAt };
  check(canonical({ ...event, scopeKey: decode<unknown>(event.scopeKey), change: decode<unknown>(event.change) })
    === canonical({ ...expected, scopeKey: decode<unknown>(expected.scopeKey) }), "paid_event_payload");
}

function assertPaidFactIdentity({ scope, provider, row, fact }: {
  scope: SandboxRecoveryPlan["scope"]; provider: SandboxThirdInvoiceEvidence; row: ReferralSandboxRow; fact: ReferralSandboxRow;
}) {
  check(row.provider === "stripe" && row.accountId === scope.accountId && row.providerMode === "test"
    && fact.provider === row.provider && fact.accountId === row.accountId && fact.mode === row.providerMode
    && fact.eventId === row.eventId && fact.objectId === row.objectId && fact.status === "paid"
    && fact.invoiceId === provider.invoice.id && fact.customerId === scope.customerId && fact.subscriptionId === scope.subscriptionId
    && fact.subscriptionItemId === scope.subscriptionItemId && fact.checkoutSessionId === scope.checkoutSessionId
    && fact.productId === scope.productId && fact.priceId === scope.priceId && fact.quantity === 1, "paid_event_fact_join");
}

function eventIndex(rows: readonly ReferralSandboxRow[]) {
  const index = new Map<string, ReferralSandboxRow>();
  const sequences = new Set<number>();
  for (const row of rows) {
    check(typeof row.eventId === "string" && row.eventId.length > 0 && !index.has(row.eventId)
      && Number.isSafeInteger(row.sequence) && Number(row.sequence) > 0 && !sequences.has(Number(row.sequence)), "event_identity");
    index.set(row.eventId, row);
    sequences.add(Number(row.sequence));
  }
  return index;
}

function payment({ evidence, paymentId }: { evidence: ReferralSandboxEvidence; paymentId: string }): TrustedPaymentSnapshot {
  const snapshots = evidence.records.snapshots.filter((row) => row.paymentId === paymentId).map((row) => decode<TrustedPaymentSnapshot>(row.snapshot));
  const result = mergePaymentSnapshots({ snapshots, complete: true });
  check(result, "native_payment_missing");
  return result;
}

function stable(rows: readonly ReferralSandboxRow[]) {
  return canonical(rows.map((row) => canonical(row)).sort());
}

function one<T>(rows: readonly T[]): T {
  check(rows.length === 1, "missing_or_ambiguous");
  return rows[0];
}

function decode<T>(value: unknown): T {
  return typeof value === "string" ? JSON.parse(value) : value as T;
}

function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("sandbox_native_invoice_recovery_evidence:" + code);
  }
}

interface NativeInput {
  plan: SandboxRecoveryPlan; accepted: SandboxRenewalProviderEvidence; baseline: ReferralSandboxEvidence;
  provider: SandboxThirdInvoiceEvidence; evidence: ReferralSandboxEvidence; stage: "unsettled" | "paid";
  originals: TrustedPaymentSnapshot[]; thirdId: string;
}
