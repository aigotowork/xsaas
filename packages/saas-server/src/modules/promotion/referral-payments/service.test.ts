/** @aiPurpose Verify durable rebate retries after lost reward or reversal responses. */
import { describe, expect, it, vi } from "vitest";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { toReferralEvidence } from "./policy";
import type { ReferralPaymentEnrollment, ReferralPaymentEvidence, ReferralPaymentPorts, ReferralPaymentReceipt } from "./contracts";

vi.mock("server-only", () => ({}));

import { createReferralPaymentsService } from "./service";

describe("rebate effect recovery", () => {
  it("reserves the original budget while waiting and replays one source after a lost admission response", async () => {
    const state = fixture();
    const service = createReferralPaymentsService(state.ports);
    const preview = await service.preview(state.input);
    await expect(service.reconcile(state.input)).rejects.toThrow("lost_admission_response");
    expect([...state.receipts.values()][0]).toMatchObject({ decision: preview, rewardId: null });
    const recovered = await service.reconcile(state.input);
    expect(recovered).toMatchObject({ decision: { status: "waiting" }, rewardId: "original-reward" });
    expect(state.issued.size).toBe(1);
    expect(state.ports.admitAward).toHaveBeenCalledTimes(2);
  });

  it.each([0, 1000])("resolved cash after review admits only a retained award (refunded=%s)", async (refundedMinor) => {
    const state = fixture();
    state.loseAdmission = false;
    state.payment.eligibleCashMinor = null;
    const service = createReferralPaymentsService(state.ports);
    expect(await service.reconcile(state.input)).toMatchObject({
      decision: { status: "review", code: "unknown_amount" }, admissionAttempted: false, rewardId: null,
    });
    expect(state.ports.admitAward).not.toHaveBeenCalled();

    state.payment.eligibleCashMinor = 1000;
    state.payment.refundedEligibleMinor = refundedMinor;
    const retained = refundedMinor === 0;
    const receipt = await service.reconcile(state.input);
    expect(receipt).toMatchObject({ admissionAttempted: retained, rewardId: retained ? "original-reward" : null,
      decision: { status: "waiting", award: { availableAt: 10100, terms: { delaySeconds: 10 } } } });
    await service.reconcile(state.input);
    expect(state.ports.admitAward).toHaveBeenCalledTimes(retained ? 1 : 0);
    expect(state.issued.size).toBe(retained ? 1 : 0);
  });

  it("replays an absolute cumulative reversal after its response was lost", async () => {
    const state = fixture();
    state.loseAdmission = false;
    const service = createReferralPaymentsService(state.ports);
    await service.reconcile(state.input);
    state.payment.refundedEligibleMinor = 400;
    await expect(service.reconcile(state.input)).rejects.toThrow("lost_reversal_response");
    expect(state.cumulative).toBe(4);
    const recovered = await service.reconcile(state.input);
    expect(recovered).toMatchObject({ reversalStatus: "succeeded", decision: { award: { revokeQuantity: 4 } } });
    expect(state.cumulative).toBe(4);
    expect(state.issued.size).toBe(1);
  });

  it("never issues a fully refunded payment that was first seen before maturity", async () => {
    const state = fixture();
    state.payment.refundedEligibleMinor = 1000;
    const service = createReferralPaymentsService(state.ports);
    const receipt = await service.reconcile(state.input);
    expect(receipt).toMatchObject({ rewardId: null, decision: { award: { retainedQuantity: 0 } } });
    expect(state.ports.admitAward).not.toHaveBeenCalled();
  });

  it("recovers and closes a lost award link even if a full refund arrives before its response", async () => {
    const state = fixture();
    state.loseReversal = false;
    const service = createReferralPaymentsService(state.ports);
    await expect(service.reconcile(state.input)).rejects.toThrow("lost_admission_response");
    state.payment.refundedEligibleMinor = 1000;
    const recovered = await service.reconcile(state.input);
    expect(recovered).toMatchObject({ rewardId: "original-reward", reversalStatus: "succeeded" });
    expect(state.ports.admitAward).toHaveBeenCalledTimes(2);
    expect(state.ports.reverseAward).toHaveBeenCalledWith(expect.objectContaining({ rewardId: "original-reward", cumulativeRevokeQuantity: 10 }));
  });

  it("holds an already planned source when later history becomes uncertain", async () => {
    const state = fixture();
    state.loseAdmission = false;
    const service = createReferralPaymentsService(state.ports);
    await service.reconcile(state.input);
    state.ports.getHistory = async () => ({ payments: [state.payment], complete: false });
    const reviewed = await service.reconcile(state.input);
    expect(reviewed).toMatchObject({ decision: { status: "review", code: "incomplete_history" }, rewardId: "original-reward" });
    expect(state.ports.holdAward).toHaveBeenCalledWith({ rewardId: "original-reward" });
    expect(reviewed?.originalAward).toMatchObject({ originalQuantity: 10, ordinal: 1 });
  });

  it("finds a committed but unlinked award before holding later uncertain history", async () => {
    const state = fixture();
    const service = createReferralPaymentsService(state.ports);
    await expect(service.reconcile(state.input)).rejects.toThrow("lost_admission_response");
    state.ports.getHistory = async () => ({ payments: [state.payment], complete: false });
    const receipt = await service.reconcile(state.input);
    expect(receipt).toMatchObject({ rewardId: "original-reward", decision: { status: "review" } });
    expect(state.ports.holdAward).toHaveBeenCalledWith({ rewardId: "original-reward" });
    expect(state.ports.admitAward).toHaveBeenCalledTimes(1);
  });

  it("preview and mutation both continue proved scan coverage without a receipt or award effect", async () => {
    const state = fixture();
    state.loseAdmission = false;
    const original = nativeEvidence();
    Object.assign(state.payment, toReferralEvidence(original));
    const service = createReferralPaymentsService(state.ports);
    const first = await service.reconcile(state.input);
    expect(first).toMatchObject({ decision: { status: "waiting" }, rewardId: "original-reward" });
    const current = { ...original, eventId: "refresh", eventCreatedAt: 1100, observedAt: 1100 };
    state.ports.getHistory = async () => ({ payments: [toReferralEvidence(current)], complete: false,
      continuation: { original, current, observations: [original, current], complete: true } });
    const save = vi.fn(state.ports.saveReceipt);
    state.ports.saveReceipt = save;
    vi.mocked(state.ports.admitAward).mockClear();
    expect(await service.preview(state.input)).toEqual({ status: "coverage_pending", identity: first!.identity });
    expect(await service.reconcile(state.input)).toEqual(first);
    expect(save).not.toHaveBeenCalled();
    expect(state.ports.admitAward).not.toHaveBeenCalled();
    expect(state.ports.holdAward).not.toHaveBeenCalled();
    expect(state.ports.reverseAward).not.toHaveBeenCalled();
    expect([...state.receipts.values()]).toEqual([first]);
  });

  it("coverage continuation returns a concurrent accepted review without overwriting or clearing it", async () => {
    const state = fixture();
    state.loseAdmission = false;
    const original = nativeEvidence();
    Object.assign(state.payment, toReferralEvidence(original));
    const service = createReferralPaymentsService(state.ports);
    const first = await service.reconcile(state.input);
    if (!first) {
      throw new Error("expected_original_receipt");
    }
    state.ports.getHistory = async () => ({ payments: [state.payment], complete: false,
      continuation: { original, current: original, observations: [original], complete: true } });
    const winner: ReferralPaymentReceipt = { ...first, decision: { status: "review", code: "unknown_amount" }, version: first.version + 1 };
    state.ports.getReceipt = async () => winner;
    const save = vi.fn(state.ports.saveReceipt);
    state.ports.saveReceipt = save;
    expect(await service.reconcile(state.input)).toEqual(winner);
    expect(save).not.toHaveBeenCalled();
    expect(state.ports.holdAward).not.toHaveBeenCalled();
    expect(state.ports.reverseAward).not.toHaveBeenCalled();
  });

  it("retains the exact core refusal instead of treating budget denial as a provider failure", async () => {
    const state = fixture();
    state.ports.admitAward = async () => ({ ok: false, failure: { code: "budget_exhausted" } });
    const receipt = await createReferralPaymentsService(state.ports).reconcile(state.input);
    expect(receipt).toMatchObject({ decision: { status: "review", code: "admission_refused" }, admissionFailure: { code: "budget_exhausted" }, rewardId: null });
    expect(state.ports.reverseAward).not.toHaveBeenCalled();
  });
});

function fixture() {
  const enrollment: ReferralPaymentEnrollment = {
    enrollmentId: "enrollment", campaignId: "campaign", campaignRevision: 1, ruleKey: "rule", buyerUserId: "buyer",
    buyerWorkspaceId: "personal", registeredAt: 0, target: { userId: "referrer", workspaceId: "referrer-space" }, startsAt: 0, paymentsUntil: 10000,
    providerScope: { provider: "stripe", accountId: "account", mode: "test" }, rule: { firstPayments: 2, paymentWindowSeconds: 10, waitingSeconds: 10,
      combinesWithDiscount: true, productRefs: [{ id: "product", revision: 1 }], reward: { kind: "amount_ratio",
        packageRef: { id: "package", revision: 1 }, currency: "usd", quantityNumerator: 1, minorDenominator: 100,
        maximumQuantity: 100, budgetUnitsPerQuantity: 1 } },
  };
  const payment: ReferralPaymentEvidence = { ...enrollment.providerScope, canonicalPaymentId: "payment", buyerUserId: "buyer",
    workspaceId: "personal", productRefs: [{ id: "product", revision: 1 }], currency: "usd", eligibleCashMinor: 1000,
    refundedEligibleMinor: 0, hasDiscount: false, discountAllowsReferral: null, paidAt: 100, status: "paid", completeness: "complete", evidenceId: "evidence" };
  const receipts = new Map<string, ReferralPaymentReceipt>();
  const issued = new Set<string>();
  const ports: ReferralPaymentPorts = {
    getEnrollment: async () => enrollment,
    getHistory: async () => ({ payments: [payment], complete: true }),
    getReceipt: async ({ identity }) => receipts.get(identity) ?? null,
    listReceipts: async () => [...receipts.values()],
    saveReceipt: async ({ receipt, expectedVersion }) => {
      if ((receipts.get(receipt.identity)?.version ?? null) !== expectedVersion) {
        return false;
      }
      receipts.set(receipt.identity, receipt);
      return true;
    },
    admitAward: vi.fn<ReferralPaymentPorts["admitAward"]>(async ({ award }) => {
      issued.add(award.identity);
      if (state.loseAdmission) {
        state.loseAdmission = false;
        throw new Error("lost_admission_response");
      }
      return { ok: true, rewardId: "original-reward" };
    }),
    findAward: async () => issued.size > 0 ? { rewardId: "original-reward" } : null,
    reverseAward: vi.fn<ReferralPaymentPorts["reverseAward"]>(async ({ cumulativeRevokeQuantity }) => {
      state.cumulative = Math.max(state.cumulative, cumulativeRevokeQuantity);
      if (state.loseReversal) {
        state.loseReversal = false;
        throw new Error("lost_reversal_response");
      }
      return { status: "succeeded" };
    }),
    holdAward: vi.fn(async () => undefined),
    now: () => 1000,
  };
  const state = { receipts, issued, payment, cumulative: 0, loseAdmission: true, loseReversal: true,
    input: { enrollmentId: "enrollment", canonicalPaymentId: "payment" }, ports };
  return state;
}


function nativeEvidence(): TrustedPaymentSnapshot {
  return { provider: "stripe", accountId: "account", mode: "test", paymentId: "payment", eventId: "original", eventCreatedAt: 100, observedAt: 100,
    source: "native_checkout", purchaseId: "purchase", customerId: "customer", subscriptionId: null, checkoutSessionId: "session", invoiceId: null,
    paymentIntentIds: ["intent"], chargeIds: ["charge"], buyerId: "buyer", target: { workspaceId: "personal" }, productRefs: [{ id: "product", revision: 1 }],
    state: "paid", paidAt: 100, currency: "usd", grossMinor: 1000, discountMinor: 0, taxMinor: 0, totalMinor: 1000, creditMinor: 0, cashPaidMinor: 1000,
    eligibleCashMinor: 1000, refundedMinor: 0, eligibleRefundedMinor: 0, refundAllocation: "none", disputed: false, disputeIds: [],
    lines: [{ lineId: "line", productId: "provider-product", priceId: "price", quantity: 1, grossMinor: 1000, discountMinor: 0, taxMinor: 0, totalMinor: 1000 }],
    discounts: [], discountAllowsReferral: true, refunds: [], completeness: "complete", reviewReasons: [] };
}
