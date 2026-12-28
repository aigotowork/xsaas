/** @aiPurpose Join native history scanning and injected referral recovery while retaining the original multi-page business assertions. */
import Stripe from "stripe";
import { beforeEach, expect, test, vi } from "vitest";
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
import type { PaymentHistoryState } from "@xsaas/saas-server/modules/billing/model/index.ts";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { mergePaymentSnapshots } from "@xsaas/saas-server/modules/billing/commerce/facts/summary.ts";
import { syncBuyerHistory } from "@xsaas/saas-server/modules/billing/commerce/facts/history.ts";
import { createReferralPaymentRecovery } from "./recovery";
import type { ReferralPaymentReceipt } from "./contracts";
import type { ReferralPaymentRecoveryDependencies } from "./ports";

const state = vi.hoisted(() => ({
  history: undefined as PaymentHistoryState | undefined,
  providerPayments: new Map<string, TrustedPaymentSnapshot>(),
  snapshots: new Map<string, TrustedPaymentSnapshot>(),
  receipts: new Map<string, ReferralPaymentReceipt>(),
  awards: new Map<string, string>(),
  closures: new Set<string>(),
  sessions: [] as { id: string; mode: string; invoice: string | null; created: number }[],
  stripe: undefined as Stripe | undefined,
  hold: vi.fn<ReferralPaymentRecoveryDependencies["rewards"]["hold"]>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/modules/billing/commerce/facts/stripe-reader.ts", () => ({
  recordStripeInvoice: async ({ invoice, eventId, eventCreatedAt, runtime }: {
    invoice: { id: string }; eventId: string; eventCreatedAt: number; runtime: { now: number };
  }) => {
    const payment = state.providerPayments.get(invoice.id);
    if (!payment) {
      return false;
    }
    state.snapshots.set(eventId, { ...payment, eventId, eventCreatedAt, observedAt: runtime.now });
    return true;
  },
  recordStripeCheckout: async () => {
    throw new Error("subscription_history_must_not_record_checkout_money");
  },
}));

function createHistoryRuntime(now: number) {
  const runtime = createTestBillingRuntime({ database: database(), now });
  runtime.repo = { ...runtime.repo, providerFacts: { ...runtime.repo.providerFacts,
    findOwnerTeam: async () => ({ id: "buyer-space", personalOwnerId: "buyer", stripeCustomerId: "customer" }),
    listBuyerCustomers: async () => [{ customerId: "customer" }],
    readHistory: async () => state.history ? { ...state.history } : null,
    async initializeHistory({ history, restart }) {
      if (restart || !state.history) {
        state.history = { ...history };
      }
    },
    async checkpointHistory({ checkpoint }) {
      if (state.history) {
        Object.assign(state.history, checkpoint);
      }
    },
  } };
  return runtime;
}

function createRecoveryFixture() {
  return createReferralPaymentRecovery({
    now: () => 8000,
    onboarding: { getReferralPaymentEnrollments: async () => [{
      enrollment: { enrollmentId: "enrollment", campaignId: "campaign", campaignRevision: 1, ruleKey: "rule", userId: "buyer",
        sourceKind: "payment", sourceId: "registration", createdAt: 100, claimId: null, rejectionCode: null,
        targetUserId: "referrer", targetWorkspaceId: "referrer-space", startsAt: 100, paymentsUntil: 100_000 },
      buyerWorkspaceId: "buyer-space", registeredAt: 50,
      revision: { campaignId: "campaign", revision: 1, name: "Frozen history enrollment", startsAt: 100, endsAt: 100_000,
        limits: { campaignClaims: 10, userClaims: 10, userPeriodClaims: 10, budgetUnits: 100 }, rules: [] },
      rule: { key: "rule", kind: "referral_payment", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: true,
        referralPayment: { firstPayments: 2, paymentWindowSeconds: 100, waitingSeconds: 2, combinesWithDiscount: true,
          productRefs: [{ id: "product", revision: 1 }], reward: { kind: "amount_ratio", packageRef: { id: "package", revision: 1 },
            currency: "usd", quantityNumerator: 1, minorDenominator: 100, maximumQuantity: 20, budgetUnitsPerQuantity: 1 } } },
    }] },
    recovery: {
      readBuyer: async () => ({ id: "buyer", verified: true, suspended: false }),
      selectBuyers: async () => { throw new Error("unused_buyer_selection"); },
      recordAttempt: async () => { throw new Error("unused_recovery_attempt"); },
      readProgressFacts: async () => { throw new Error("unused_progress_read"); },
    },
    payments: {
      async getPaymentEvidence({ scope, paymentId, eventId }) {
        const observations = [...state.snapshots.values()].filter((payment) => payment.paymentId === paymentId
          && payment.provider === scope.provider && payment.accountId === scope.accountId && payment.mode === scope.mode);
        return { original: observations.find((payment) => payment.eventId === eventId) ?? null, observations, complete: true };
      },
      listPayments: async () => ({ payments: [...new Set([...state.snapshots.values()].map((item) => item.paymentId))].flatMap((paymentId) => {
        // The injected Map is exhaustive; only native scanner checkpoints establish provider coverage below.
        const payment = mergePaymentSnapshots({ snapshots: [...state.snapshots.values()].filter((item) => item.paymentId === paymentId), complete: true });
        return payment ? [payment] : [];
      }), paymentsComplete: true, historyComplete: state.history?.stage === "complete", completeThrough: state.history?.completeThrough ?? null, nextCursor: null }),
    },
    async syncHistory({ buyerId, now, restart }) {
      if (!state.stripe) {
        throw new Error("history_fixture_provider_missing");
      }
      return syncBuyerHistory({ buyerId, restart, stripe: state.stripe, scope: { provider: "stripe", accountId: "account", mode: "test" },
        runtime: createHistoryRuntime(now) });
    },
    claims: { async claimFromFact(input) {
      const existing = state.awards.get(input.source.sourceId);
      const rewardId = existing ?? `reward-${input.source.sourceId}`;
      state.awards.set(input.source.sourceId, rewardId);
      const claimId = `claim-${input.source.sourceId}`;
      const createdAt = input.now ?? 0;
      const startsAt = input.sourceOccurredAt + input.reward.delaySeconds * 1000;
      return { ok: true, value: {
        claim: { claimId, campaignId: input.campaignId, campaignRevision: 1, ruleKey: input.ruleKey,
          actorUserId: input.actor.userId, target: input.target, source: input.source, periodKey: input.periodKey, requestKey: input.requestKey, createdAt },
        rewards: [{ rewardId, claimId, campaignId: input.campaignId, campaignRevision: 1, ruleKey: input.ruleKey,
          source: input.source, target: input.target, packageRef: input.reward.packageRef, quantity: input.reward.quantity,
          budgetUnits: input.reward.budgetUnits, startsAt, expiresAt: input.reward.validitySeconds === undefined ? null : startsAt + input.reward.validitySeconds * 1000,
          status: "pending", createdAt }], replayed: Boolean(existing),
      } };
    } },
    rewards: { hold: state.hold, reverse: async () => ({ status: "succeeded", reward: null }) },
    repo: {
      listReceipts: async () => [...state.receipts.values()], getProviderScope: async () => null,
      getReceipt: async ({ identity }) => state.receipts.get(identity) ?? null,
      getRequestKey: async ({ identity }) => identity,
      findAward: async () => null,
      listDue: async () => [],
      postpone: async () => { throw new Error("unused_receipt_postpone"); },
      async saveReceipt({ receipt, expectedVersion }) {
        if ((state.receipts.get(receipt.identity)?.version ?? null) !== expectedVersion) {
          return false;
        }
        state.receipts.set(receipt.identity, receipt);
        // This port models accepted-review closure; the retained real-D1 cases prove SQL and funding separately.
        if (receipt.decision.status === "review" && state.awards.has(receipt.canonicalPaymentId)) {
          state.closures.add(receipt.canonicalPaymentId);
        }
        return true;
      },
    },
  });
}

beforeEach(() => {
  state.history = undefined;
  for (const items of [state.providerPayments, state.snapshots, state.receipts, state.awards]) {
    items.clear();
  }
  state.closures.clear();
  state.hold.mockReset().mockResolvedValue(null);
  state.sessions.splice(0, state.sessions.length, { id: "session", mode: "subscription", invoice: "first", created: 1000 });
  state.stripe = new Stripe("sk_test_synthetic_history");
  Object.assign(state.stripe, {
    accounts: { retrieve: async () => ({ id: "account" }) },
    invoices: { list: async ({ limit, starting_after, created }: { limit: number; starting_after?: string; created: { lte: number } }) =>
      providerPage({ rows: [...state.providerPayments.keys()].filter((id) => state.providerPayments.get(id)!.paidAt! <= created.lte * 1000)
        .sort().map((id) => ({ id, status: "paid" })), limit, cursor: starting_after }),
    retrieve: async (id: string) => ({ id }) },
    checkout: { sessions: { list: async ({ limit, starting_after, created }: { limit: number; starting_after?: string; created: { lte: number } }) =>
      providerPage({ rows: state.sessions.filter((row) => row.created <= created.lte * 1000), limit, cursor: starting_after }) } },
  });
});

test.each([1, 2])("native history/runtime: %i Session pages preserve a committed first award during benign refresh", async (pages) => {
  const first = await prepareRefresh({ pages });
  const trace = [];
  for (let pass = 0; pass < 4; pass++) {
    const result = await createRecoveryFixture().reconcile({ buyerId: "buyer", now: 16_000 });
    trace.push({ progress: result.history?.status, receipt: receipt("first"), closed: state.closures.has("first") });
  }
  expect(trace.map((row) => row.progress)).toEqual(pages === 1
    ? ["scanning", "complete", "complete", "complete"] : ["scanning", "scanning", "complete", "complete"]);
  expect(trace[0].receipt).toEqual(first);
  expect(receipt("first")).toMatchObject({ decision: { status: "eligible", award: { ordinal: 1 } }, originalAward: first.originalAward, rewardId: first.rewardId });
  expect(receipt("second")).toMatchObject({ decision: { status: "eligible", award: { ordinal: 2 } }, rewardId: "reward-second" });
  expect(state.awards.size).toBe(2);
  expect.soft(trace.map((row) => ({ receipt: row.receipt.decision.status, closed: row.closed })),
    "scan-only refresh must preserve the existing award through every call")
    .toEqual(Array.from({ length: 4 }, () => ({ receipt: "eligible", closed: false })));
  expect.soft(state.hold).not.toHaveBeenCalled();
});

test.each(["refund", "dispute", "identity", "cash"] as const)("native history/runtime: known %s still stops original award funding while scanning", async (kind) => {
  const first = await prepareRefresh({ pages: 2 });
  await createRecoveryFixture().reconcile({ buyerId: "buyer", now: 16_000 });
  expect(state.closures.has("first")).toBe(false);
  const original = state.providerPayments.get("first")!;
  const negative: TrustedPaymentSnapshot = { ...original, eventId: `negative-${kind}`, eventCreatedAt: 16_000, observedAt: 16_000,
    ...(kind === "refund" ? { refundedMinor: 1000, eligibleRefundedMinor: 1000 }
      : kind === "dispute" ? { disputed: true, disputeIds: ["dispute"] }
      : kind === "identity" ? { target: { workspaceId: "different-space" } }
      : { cashPaidMinor: 1001, eligibleCashMinor: 1001, totalMinor: 1001 }) };
  state.snapshots.set(negative.eventId, negative);
  const result = await createRecoveryFixture().reconcile({ buyerId: "buyer", now: 16_000 });
  expect(result.history?.status).toBe("scanning");
  expect(state.closures.has("first")).toBe(true);
  expect(state.hold).toHaveBeenCalledWith({ rewardId: first.rewardId });
  expect(state.awards.size).toBe(1);
});

test("native history/runtime: missing exact original evidence cannot be inferred from an unchanged award quantity", async () => {
  const first = await prepareRefresh({ pages: 2 });
  const originalReference: unknown = JSON.parse(first.originalAward!.evidenceId);
  if (!Array.isArray(originalReference) || typeof originalReference[1] !== "string") {
    throw new Error("expected_native_original_evidence");
  }
  // This isolated fixture removes only the referenced observation, retaining the other positive money observations.
  state.snapshots.delete(originalReference[1]);
  await createRecoveryFixture().reconcile({ buyerId: "buyer", now: 16_000 });
  await createRecoveryFixture().reconcile({ buyerId: "buyer", now: 16_000 });
  expect(state.history?.stage).toBe("sessions");
  expect(receipt("first")).toMatchObject({ decision: { status: "review", code: "incomplete_history" }, rewardId: first.rewardId });
  expect(state.closures.has("first")).toBe(true);
  expect(state.hold).toHaveBeenCalledWith({ rewardId: first.rewardId });
  expect(state.awards.size).toBe(1);
});

async function prepareRefresh({ pages }: { pages: number }) {
  const first = payment({ id: "first", paidAt: 5000 });
  state.providerPayments.set("first", first);
  state.snapshots.set(first.eventId, first);
  for (let pass = 0; pass < 2; pass++) {
    await createRecoveryFixture().reconcile({ buyerId: "buyer", now: 8000 });
  }
  const accepted = receipt("first");
  expect(accepted).toMatchObject({ decision: { status: "eligible" }, rewardId: "reward-first" });
  expect(state.history).toMatchObject({ stage: "complete", completeThrough: 7000 });
  const second = payment({ id: "second", paidAt: 12_000 });
  state.providerPayments.set("second", second);
  state.snapshots.set(second.eventId, second);
  if (pages === 2) {
    state.sessions.push(...Array.from({ length: 5 }, (_, index) => ({ id: `expired-${index}`, mode: "subscription", invoice: null, created: 12_000 })));
  }
  return accepted;
}

function providerPage<T extends { id: string }>({ rows, limit, cursor }: { rows: T[]; limit: number; cursor?: string }) {
  const start = cursor ? rows.findIndex((row) => row.id === cursor) + 1 : 0;
  if (cursor && start === 0) {
    throw new Error("unknown_history_fixture_cursor");
  }
  return { data: rows.slice(start, start + limit), has_more: start + limit < rows.length };
}

function receipt(paymentId: string): ReferralPaymentReceipt {
  const found = [...state.receipts.values()].find((row) => row.canonicalPaymentId === paymentId);
  if (!found) {
    throw new Error(`history_fixture_receipt_missing:${paymentId}`);
  }
  return found;
}

function database(): D1Database {
  function unexpectedSql(): never {
    throw new Error("unexpected_sql");
  }
  const session = { prepare: unexpectedSql, batch: async () => [], getBookmark: () => null } satisfies D1DatabaseSession;
  return { prepare: session.prepare, batch: session.batch, withSession: () => session,
    exec: unexpectedSql, dump: unexpectedSql } satisfies D1Database;
}

function payment({ id, paidAt }: { id: string; paidAt: number }): TrustedPaymentSnapshot {
  return { provider: "stripe", accountId: "account", mode: "test", paymentId: id, eventId: `signed-${id}`, eventCreatedAt: paidAt,
    source: "native_checkout", purchaseId: "purchase", customerId: "customer", subscriptionId: "subscription", checkoutSessionId: id === "first" ? "session" : null,
    invoiceId: id, paymentIntentIds: [`intent-${id}`], chargeIds: [`charge-${id}`], buyerId: "buyer", target: { workspaceId: "buyer-space" },
    productRefs: [{ id: "product", revision: 1 }], state: "paid", paidAt, observedAt: paidAt, currency: "usd",
    grossMinor: 1000, discountMinor: 0, taxMinor: 0, creditMinor: 0, totalMinor: 1000, cashPaidMinor: 1000, eligibleCashMinor: 1000,
    eligibleRefundedMinor: 0, refundedMinor: 0, refundAllocation: "none", discounts: [], discountAllowsReferral: true,
    lines: [{ lineId: `line-${id}`, productId: "provider-product", priceId: "price", quantity: 1, grossMinor: 1000, discountMinor: 0, taxMinor: 0, totalMinor: 1000 }],
    refunds: [], disputed: false, disputeIds: [], completeness: "complete", reviewReasons: [] };
}
