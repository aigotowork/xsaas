/** @aiPurpose Verify production rebate composition uses frozen enrollment and trusted payment facts. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import type { ReferralPaymentReceipt } from "./contracts";
import { mergePaymentSnapshots } from "@xsaas/saas-server/modules/billing/commerce/facts/summary.ts";

const fixture = vi.hoisted(() => {
  function payment(): TrustedPaymentSnapshot {
    return { provider: "stripe", accountId: "account", mode: "test", paymentId: "payment", eventId: "event", eventCreatedAt: 500,
      source: "native_checkout", purchaseId: "purchase", customerId: "customer", subscriptionId: null, checkoutSessionId: "session", invoiceId: null,
      paymentIntentIds: ["intent"], chargeIds: ["charge"], buyerId: "buyer", target: { workspaceId: "buyer-space" },
      productRefs: [{ id: "product", revision: 1 }], state: "paid", paidAt: 500, observedAt: 900, currency: "USD",
      grossMinor: 1000, discountMinor: 0, taxMinor: 0, creditMinor: 0, totalMinor: 1000, cashPaidMinor: 1000, eligibleCashMinor: 1000,
      eligibleRefundedMinor: 0, refundedMinor: 0, refundAllocation: "none", discounts: [], discountAllowsReferral: true,
      lines: [{ lineId: "line", productId: "provider-product", priceId: "price", quantity: 1, grossMinor: 1000, discountMinor: 0, taxMinor: 0, totalMinor: 1000 }],
      refunds: [], disputed: false, disputeIds: [], completeness: "complete", reviewReasons: [] };
  }
  const additionalPayments: TrustedPaymentSnapshot[] = [];
  return { receipts: new Map<string, ReferralPaymentReceipt>(), payment: payment(), newPayment: payment, additionalPayments, firstPayments: 1,
    historyComplete: true, localPaymentsComplete: true, completeThrough: 10000, saveChanged: true, claim: vi.fn(), reverse: vi.fn(), hold: vi.fn(), sync: vi.fn(), evidence: vi.fn() };
});
vi.mock("server-only", () => ({}));
import { createReferralPaymentRecovery } from "./recovery";

function createRecovery({ database, now }: { database: D1Database; now: number }) {
  return createReferralPaymentRecovery({ now: () => now,
    claims: { claimFromFact: fixture.claim }, rewards: { reverse: fixture.reverse, hold: fixture.hold },
    onboarding: {
  getReferralPaymentEnrollments: async () => [{
    enrollment: { enrollmentId: "enrollment", campaignId: "campaign", campaignRevision: 1, ruleKey: "rule",
      userId: "buyer", sourceKind: "payment", sourceId: "registration", createdAt: 100, claimId: null, rejectionCode: null, targetUserId: "referrer", targetWorkspaceId: "referrer-space", startsAt: 100, paymentsUntil: 10000 },
    buyerWorkspaceId: "buyer-space", registeredAt: 50, revision: { campaignId: "campaign", revision: 1, name: "Frozen enrollment", startsAt: 0, endsAt: 200, limits: { campaignClaims: 10, userClaims: 10, userPeriodClaims: 10, budgetUnits: 100 }, rules: [] },
    rule: { key: "rule", kind: "referral_payment", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: true, referralPayment: { firstPayments: fixture.firstPayments, paymentWindowSeconds: 10, waitingSeconds: 2,
      combinesWithDiscount: true, productRefs: [{ id: "product", revision: 1 }], reward: { kind: "amount_ratio",
        packageRef: { id: "package", revision: 1 }, currency: "usd", quantityNumerator: 1, minorDenominator: 100,
        maximumQuantity: 20, budgetUnitsPerQuantity: 1 } } },
  }],
    },
    repo: {
  listReceipts: async () => [...fixture.receipts.values()],
  getProviderScope: async () => null,
  getReceipt: async ({ identity }: { identity: string }) => fixture.receipts.get(identity) ?? null,
  saveReceipt: async ({ receipt }: { receipt: ReferralPaymentReceipt }) => {
    if (fixture.saveChanged) {
      fixture.receipts.set(receipt.identity, receipt);
    }
    return fixture.saveChanged;
  },
  getRequestKey: async () => "durable-receipt-key",
  findAward: async () => null,
  listDue: async () => [],
      postpone: async () => undefined,
    },
    recovery: {
      readBuyer: async () => ({ id: "buyer", verified: true, suspended: false }),
      selectBuyers: async () => (await database.withSession("first-primary").prepare("selected buyer fixture").all<{ buyerId: string }>()).results,
      recordAttempt: async () => undefined,
      readProgressFacts: async () => { throw new Error("unused_progress_read"); },
    },
    payments: { getPaymentEvidence: fixture.evidence, listPayments: async () => ({ payments: [fixture.payment, ...fixture.additionalPayments], paymentsComplete: fixture.localPaymentsComplete, historyComplete: fixture.historyComplete, completeThrough: fixture.completeThrough, nextCursor: null }) },
    syncHistory: fixture.sync,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  fixture.receipts.clear();
  fixture.historyComplete = true;
  fixture.localPaymentsComplete = true;
  fixture.evidence.mockResolvedValue({ original: null, observations: [], complete: false });
  fixture.completeThrough = 10000;
  fixture.saveChanged = true;
  fixture.claim.mockResolvedValue({ ok: true, value: { rewards: [{ rewardId: "original-reward" }] } });
  fixture.reverse.mockResolvedValue({ status: "succeeded" });
  fixture.sync.mockResolvedValue({ status: "complete", completeThrough: 10000 });
  fixture.payment = fixture.newPayment();
  fixture.additionalPayments.length = 0;
  fixture.firstPayments = 1;
});

describe("production rebate composition", () => {
  it("returns actual bounded selected-buyer reconciliation and confirmed receipt writes", async () => {
    const database = recoveryDatabase();
    const result = await runRecovery({ database, now: 1000 });
    expect(result).toMatchObject({ buyers: 1, examined: 1, failed: 0, results: [{ buyerUserId: "buyer", selected: true,
      execution: "settled", reconciliation: { receiptAdvanced: true, waiting: 1, history: { status: "complete" } } }] });
  });

  it("returns a caught invocation failure as unknown advancement, without pretending a durable failure record exists", async () => {
    const database = recoveryDatabase();
    fixture.sync.mockRejectedValueOnce(new Error("fixture_provider_failure"));
    const result = await runRecovery({ database, now: 1000 });
    expect(result).toEqual({ buyers: 1, examined: 0, failed: 1, results: [{ buyerUserId: "buyer", selected: true,
      execution: "failed", code: "reconciliation_failed", advancement: "unknown" }] });
    expect(fixture.receipts.size).toBe(0);
  });

  it("does not claim receipt advancement when the native receipt write loses", async () => {
    fixture.saveChanged = false;
    expect(await runReconciliation(input())).toMatchObject({ examined: 0, receiptAdvanced: false });
    expect(fixture.receipts.size).toBe(0);
    expect(fixture.claim).not.toHaveBeenCalled();
  });

  it("admits an enrolled post-campaign payment using its original registration, source time and due date", async () => {
    expect(await runReconciliation(input())).toMatchObject({ examined: 1, waiting: 1 });
    expect(fixture.claim).toHaveBeenCalledWith(expect.objectContaining({ enrollmentId: "enrollment", registeredAt: 50,
      sourceOccurredAt: 500, reward: expect.objectContaining({ quantity: 10, delaySeconds: 2 }),
      actor: expect.objectContaining({ userId: "buyer", personalWorkspaceId: "buyer-space" }),
      target: { userId: "referrer", workspaceId: "referrer-space" }, requestKey: "durable-receipt-key" }));
  });

  it("does not treat pending drafts as earlier paid transactions", async () => {
    fixture.payment.state = "pending";
    expect(await runReconciliation(input())).toMatchObject({ examined: 0 });
    expect(fixture.claim).not.toHaveBeenCalled();
  });

  it("N=2 excludes failed/action attempts and keeps the recovered third invoice payment_limit across late failure replay", async () => {
    fixture.firstPayments = 2;
    const second = { ...fixture.newPayment(), paymentId: "second-invoice", invoiceId: "in_second", paidAt: 600 };
    const failed: TrustedPaymentSnapshot = { ...fixture.newPayment(), paymentId: "third-invoice", invoiceId: "in_third",
      state: "failed", eventId: "evt_failed", paidAt: null, eligibleCashMinor: null, eligibleRefundedMinor: null };
    const action: TrustedPaymentSnapshot = { ...failed, state: "pending", eventId: "evt_action", observedAt: 1100 };
    fixture.additionalPayments.push(second, failed, action);
    expect(await runReconciliation(input())).toMatchObject({ examined: 2, waiting: 2 });
    expect(fixture.claim).toHaveBeenCalledTimes(2);
    expect([...fixture.receipts.values()]).toHaveLength(2);

    const paid: TrustedPaymentSnapshot = { ...failed, state: "paid", eventId: "evt_recovered", paidAt: 700,
      eligibleCashMinor: 1000, eligibleRefundedMinor: 0, observedAt: 1000 };
    const recovered = mergePaymentSnapshots({ snapshots: [action, paid, failed, paid], complete: true });
    expect(recovered).toMatchObject({ paymentId: failed.paymentId, invoiceId: failed.invoiceId, state: "paid", paidAt: 700 });
    fixture.additionalPayments.splice(0, fixture.additionalPayments.length, second, recovered!);
    expect(await runReconciliation(input())).toMatchObject({ examined: 3, waiting: 2, ineligible: 1 });
    expect([...fixture.receipts.values()].find((receipt) => receipt.canonicalPaymentId === failed.paymentId)).toMatchObject({
      decision: { status: "ineligible", code: "payment_limit" }, rewardId: null, originalAward: null,
    });
    await runReconciliation(input());
    expect(fixture.claim).toHaveBeenCalledTimes(2);
    expect([...fixture.receipts.values()]).toHaveLength(3);
  });

  it("normalizes producer currency casing while retaining a real currency mismatch", async () => {
    fixture.payment.currency = "JPY";
    expect(await runReconciliation(input())).toMatchObject({ examined: 1, review: 1 });
    expect([...fixture.receipts.values()]).toMatchObject([{ decision: { status: "review", code: "currency_mismatch" }, rewardId: null }]);
    expect(fixture.claim).not.toHaveBeenCalled();
  });

  it("requires the full provider scan fence to cover the payment before reserving an award", async () => {
    fixture.completeThrough = 100;
    fixture.sync.mockResolvedValue({ status: "complete", completeThrough: 100 });
    expect(await runReconciliation(input())).toMatchObject({ review: 1 });
    expect(fixture.sync).toHaveBeenCalledWith(expect.objectContaining({ restart: true }));
    expect(fixture.claim).not.toHaveBeenCalled();
  });

  it("never grants scan continuation when local snapshot enumeration is truncated", async () => {
    await runReconciliation(input());
    fixture.historyComplete = false;
    fixture.localPaymentsComplete = false;
    fixture.payment = { ...fixture.payment, observedAt: 1001 };
    fixture.sync.mockResolvedValue({ status: "scanning", completeThrough: null, reviewReason: null });
    expect(await runReconciliation(input())).toMatchObject({ review: 1 });
    expect(fixture.evidence).not.toHaveBeenCalled();
    expect(fixture.hold).toHaveBeenCalledWith({ rewardId: "original-reward" });
    expect(fixture.claim).toHaveBeenCalledTimes(1);
  });

  it("passes cumulative refund quantity through the original Rewards source adapter", async () => {
    await runReconciliation(input());
    fixture.payment = { ...fixture.payment, observedAt: 1001, refundedMinor: 400, eligibleRefundedMinor: 400 };
    await runReconciliation(input());
    expect(fixture.reverse).toHaveBeenCalledWith(expect.objectContaining({ rewardId: "original-reward", originalQuantity: 10, cumulativeRevokeQuantity: 4 }));
    expect(fixture.claim).toHaveBeenCalledTimes(1);
  });
});

function input() {
  const session = {
    prepare: () => { throw new Error("unexpected_sql"); },
    batch: async () => [],
    getBookmark: () => null,
  } satisfies D1DatabaseSession;
  const database = {
    prepare: session.prepare,
    batch: session.batch,
    withSession: () => session,
    exec: async () => { throw new Error("unexpected_sql"); },
    dump: async () => { throw new Error("unexpected_sql"); },
  } satisfies D1Database;
  return { buyerId: "buyer", now: 1000, database };
}

function recoveryDatabase(): D1Database {
  const original = input().database;
  const statement: D1PreparedStatement = { bind: vi.fn(), first: vi.fn(), run: vi.fn(), all: vi.fn(), raw: vi.fn() };
  vi.mocked(statement.bind).mockReturnValue(statement);
  vi.mocked(statement.all).mockResolvedValue({ results: [{ buyerId: "buyer" }], success: true,
    meta: { duration: 0, size_after: 0, rows_read: 1, rows_written: 0, last_row_id: 0, changed_db: false, changes: 0 } });
  return { ...original, withSession: () => ({ ...original.withSession(), prepare: () => statement }) };
}

function runReconciliation(command: ReturnType<typeof input>) {
  return createRecovery(command).reconcile({ buyerId: command.buyerId, now: command.now });
}
function runRecovery(input: { database: D1Database; now: number }) {
  return createRecovery(input).recover({ now: input.now });
}
