/** @aiPurpose Build synthetic third-invoice checkpoints with original Repo event columns; release only test-owned temporary paths. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, vi } from "vitest";
import { nativeRenewalFixture } from "../../subscription-renewal/fixtures";
import { recoveryFixture } from "./fixture";
import { prepareSandboxThirdInvoice, advanceSandboxThirdClock, readSandboxThirdInvoice, recoverSandboxThirdInvoice } from "../provider";
import { normalizeInvoicePayment } from "@xsaas/saas-server/modules/billing/commerce/facts/normalize.ts";
import { referralPaymentIdentity } from "@xsaas/saas-server/modules/promotion/referral-payments/policy.ts";
import type { ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import { buildBillingEvent } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import type { PaymentFact } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { ReferralSandboxRow } from "../../referral-payments/evidence";
import type Stripe from "stripe";

const owned: string[] = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  for (const path of owned.splice(0)) {
    await rm(path, { force: true, recursive: true });
  }
});

/** @aiUsage Build a synthetic recovered third invoice after an originally failed observation. */
export async function recoveredFixture() {
  const fixture = await nativeThirdFixture({ experiment: "decline", discountedFirst: true });
  const provider = await recoverSandboxThirdInvoice(fixture.transport);
  await advanceSandboxThirdClock({ input: fixture.transport, purpose: "history" });
  provider.clock.frozen_time += 1;
  return { ...fixture, provider, evidence: paidCheckpoint({ fixture, provider }), stage: "paid" as const };
}

/** @aiUsage Use the production Repo descriptor for event columns and the accepted stream for sequence. */
export function paymentEventFixture({ scope, fact, createdAt, sequence }: {
  scope: ReturnType<typeof nativeRenewalFixture>["scope"]; fact: PaymentFact; createdAt: number; sequence: number;
}): ReferralSandboxRow {
  const descriptor = buildBillingEvent({ input: { target: { workspaceId: scope.buyerWorkspaceId },
    requestKey: `payment:${fact.eventId}:${fact.objectId}`, actor: { kind: "provider", id: scope.accountId }, reason: fact.status, correlationId: scope.purchaseId },
    type: `payment.${fact.status}`, eventId: `payment:${JSON.stringify([fact.provider, fact.accountId, fact.mode, fact.eventId, fact.objectId])}`,
    now: createdAt, occurredAt: fact.occurredAt, sourceId: scope.purchaseId,
    change: { kind: "payment", action: fact.status, productRef: scope.productRef, coverageStart: fact.coverageStart, coverageEnd: fact.coverageEnd } });
  // The Repo descriptor owns event columns/defaults; sequence belongs to the fixture's accepted stream.
  // Decode only INSERT columns so the conflict target cannot overwrite the event ID.
  const columns = [...descriptor.query.slice(0, descriptor.query.indexOf(" SELECT ")).matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  return { sequence, ...Object.fromEntries(columns.map((column, index) => [column, descriptor.values![index]])) };
}

/** @aiUsage Append only the original third paid fact, event, snapshot and payment-limit receipt. */
export function paidCheckpoint({ fixture, provider }: {
  fixture: Awaited<ReturnType<typeof nativeThirdFixture>>; provider: Awaited<ReturnType<typeof readSandboxThirdInvoice>>;
}) {
  const evidence = structuredClone(fixture.evidence);
  const paid = normalized({ fixture, provider, stage: "paid" });
  evidence.records.snapshots = [...evidence.records.snapshots, { paymentId: paid.paymentId, snapshot: paid }];
  evidence.records.histories = [{ ...evidence.records.histories[0], completeThrough: provider.clock.frozen_time * 1000 }];
  const { scope } = fixture.plan;
  const origin = provider.events.find((event) => event.id === "evt_third_paid")!;
  const fact: PaymentFact = { provider: "stripe", accountId: scope.accountId, mode: "test", eventId: origin.id,
    objectId: provider.lines[0].id, checkoutSessionId: scope.checkoutSessionId, customerId: scope.customerId,
    subscriptionId: scope.subscriptionId, subscriptionItemId: scope.subscriptionItemId, invoiceId: provider.invoice.id,
    productId: scope.productId, priceId: scope.priceId, quantity: 1, status: "paid",
    coverageKey: JSON.stringify([provider.invoice.id, provider.lines[0].id]), coverageStart: provider.lines[0].period.start * 1000,
    coverageEnd: provider.lines[0].period.end * 1000, anchor: fixture.accepted.origin.lines[0].period.start * 1000,
    occurredAt: origin.created * 1000 };
  const createdAt = provider.wallObservedAtSeconds * 1000;
  evidence.records.paymentFacts = [...evidence.records.paymentFacts, { id: "fact_third", purchaseId: scope.purchaseId,
    provider: fact.provider, accountId: fact.accountId, providerMode: fact.mode, eventId: fact.eventId, objectId: fact.objectId,
    status: fact.status, coverageKey: fact.coverageKey, coverageStart: fact.coverageStart, coverageEnd: fact.coverageEnd,
    anchor: fact.anchor, occurredAt: fact.occurredAt, fact, processedAt: createdAt, nextAttemptAt: null, createdAt }];
  evidence.records.events = [...evidence.records.events, paymentEventFixture({ scope, fact, createdAt,
    sequence: Math.max(...evidence.records.events.map((event) => Number(event.sequence))) + 1 })];
  const enrollment = (evidence.records.referralPayments[0].receipt as ReferralPaymentReceipt).enrollment;
  const receipt: ReferralPaymentReceipt = { identity: referralPaymentIdentity({ enrollment, canonicalPaymentId: paid.paymentId }), enrollment,
    canonicalPaymentId: paid.paymentId, decision: { status: "ineligible", code: "payment_limit" }, originalAward: null,
    cumulativeRevokeQuantity: 0, admissionFailure: null, admissionAttempted: false, rewardId: null, reversalStatus: "none",
    createdAt: provider.clock.frozen_time * 1000, updatedAt: provider.clock.frozen_time * 1000, version: 1 };
  evidence.records.referralPayments = [...evidence.records.referralPayments, { canonicalPaymentId: paid.paymentId, receipt }];
  return evidence;
}

/** @aiUsage Allocate test-owned temporary transport and native original-payment rows. */
export async function nativeThirdFixture({ experiment, discountedFirst = false, dualAuthentication = false }: {
  experiment: "decline" | "authentication"; discountedFirst?: boolean; dualAuthentication?: boolean;
}) {
  const baseline = nativeRenewalFixture({ discountedFirst });
  baseline.evidence.records.events = baseline.evidence.records.events.map((event, index) => ({ ...event, sequence: index + 1 }));
  const directory = await mkdtemp(join(tmpdir(), "commerce-p3-sandbox-native-unit-"));
  owned.push(directory);
  const transport = recoveryFixture({ directory, experiment, accepted: baseline.provider, dualAuthentication });
  await prepareSandboxThirdInvoice(transport);
  await advanceSandboxThirdClock({ input: transport, purpose: "boundary" });
  await advanceSandboxThirdClock({ input: transport, purpose: "finalization" });
  const provider = await readSandboxThirdInvoice(transport);
  const fixture = { plan: transport.plan, accepted: baseline.provider, baseline: baseline.evidence,
    provider, evidence: structuredClone(baseline.evidence), stage: "unsettled" as const, transport };
  const snapshots = provider.events.filter((event) => event.type === "invoice.payment_failed" || event.type === "invoice.payment_action_required")
    .map((event) => normalized({ fixture, provider, stage: "unsettled", event }));
  fixture.evidence.records.snapshots = [...fixture.evidence.records.snapshots, ...snapshots.map((snapshot) => ({ paymentId: snapshot.paymentId, snapshot }))];
  return fixture;
}

/** @aiUsage Normalize a synthetic provider observation using its original event identity and timestamps. */
export function normalized({ fixture, provider, stage, event }: {
  fixture: Pick<Awaited<ReturnType<typeof nativeThirdFixture>>, "plan">;
  provider: Awaited<ReturnType<typeof readSandboxThirdInvoice>>; stage: "unsettled" | "paid"; event?: Stripe.Event;
}) {
  const { scope } = fixture.plan;
  const original = event ?? provider.events.find((item) => item.type === (stage === "paid" ? "invoice.paid"
    : fixture.plan.experiment === "decline" ? "invoice.payment_failed" : "invoice.payment_action_required"))!;
  return normalizeInvoicePayment({ scope: { provider: "stripe", accountId: scope.accountId, mode: "test" },
    owner: { source: "native_checkout", target: { workspaceId: scope.buyerWorkspaceId }, buyerId: scope.buyerUserId,
      purchaseId: scope.purchaseId, productRefs: [scope.productRef], nativeLine: { productId: scope.productId, priceId: scope.priceId, quantity: 1 } },
    invoice: provider.invoice, lines: provider.lines, cash: provider.cash, eventId: original.id, eventCreatedAt: original.created * 1000,
    observedAt: provider.wallObservedAtSeconds * 1000, complete: true,
    ...(stage === "unsettled" ? { unsettledState: original.type === "invoice.payment_failed" ? "failed" as const : "pending" as const } : {}) });
}
