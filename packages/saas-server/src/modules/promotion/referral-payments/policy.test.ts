/** @aiPurpose Exercise financial rebate boundaries, chronology and cumulative integer refunds. */
import { describe, expect, it } from "vitest";
import { referralPaymentIdentity, selectReferralPayment, toReferralEvidence, validateReferralPaymentReward } from "./policy";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import type { ReferralPaymentEnrollment, ReferralPaymentEvidence, ReferralPaymentReceipt, ReferralPaymentHistory } from "./contracts";

describe("referral payment decisions", () => {
  it("uses actual cash minor units and applies the cap after exact division", () => {
    const result = select({ payment: payment({ eligibleCashMinor: 1099 }) });
    expect(result).toMatchObject({ status: "eligible", award: { originalQuantity: 10, retainedQuantity: 10 } });
    expect(select({ payment: payment({ eligibleCashMinor: Number.MAX_SAFE_INTEGER }) })).toMatchObject({ award: { originalQuantity: 20 } });
  });

  it("normalizes zero cash without assigning a first-payment slot", () => {
    expect(select({ payment: payment({ eligibleCashMinor: 0 }) })).toEqual({ status: "ineligible", code: "zero_cash" });
  });

  it("requires full history even when the latest webhook is a verified paid event", () => {
    expect(selectReferralPayment({ enrollment: enrollment(), canonicalPaymentId: "p1", history: { payments: [payment()], complete: false }, now: 1000 }))
      .toEqual({ status: "review", code: "incomplete_history" });
  });

  it("sorts by payment time and keeps fully refunded earlier payments in the limit", () => {
    const result = selectReferralPayment({ enrollment: enrollment({ firstPayments: 1 }), canonicalPaymentId: "p2",
      history: { payments: [payment({ canonicalPaymentId: "p2", paidAt: 300 }), payment({ refundedEligibleMinor: 1000 })], complete: true }, now: 1000 });
    expect(result).toEqual({ status: "ineligible", code: "payment_limit" });
  });

  it.each([
    { id: "p1", ordinal: 1 },
    { id: "p2", ordinal: 2 },
    { id: "p3", ordinal: null },
  ])("identical duplicate facts do not consume another first-N slot for $id", ({ id, ordinal }) => {
    const first = payment();
    const history = { payments: [payment({ canonicalPaymentId: "p3", paidAt: 300 }), first,
      payment({ canonicalPaymentId: "p2", paidAt: 200 }), { ...first }], complete: true };
    const result = selectReferralPayment({ enrollment: enrollment({ firstPayments: 2 }), canonicalPaymentId: id, history, now: 1000 });
    if (ordinal === null) {
      expect(result).toEqual({ status: "ineligible", code: "payment_limit" });
    } else {
      expect(result).toMatchObject({ status: "eligible", award: { ordinal, canonicalPaymentId: id, originalQuantity: 10 } });
    }
  });

  it.each([
    { paidAt: 99, accepted: false },
    { paidAt: 100, accepted: true },
    { paidAt: 101, accepted: true },
    { paidAt: 9999, accepted: true },
    { paidAt: 10000, accepted: false },
    { paidAt: 10001, accepted: false },
  ])("enrolled payment window is inclusive at start and exclusive at end: $paidAt", ({ paidAt, accepted }) => {
    const fixedWindow = { ...enrollment(), startsAt: 100, paymentsUntil: 10000 };
    const result = select({ enrollment: fixedWindow, payment: payment({ paidAt }), now: 11000 });
    expect(result).toMatchObject(accepted ? { status: "eligible", award: { ordinal: 1 } } : { status: "ineligible", code: "outside_terms" });
  });

  it("holds a late earlier payment for review instead of silently displacing an awarded slot", () => {
    const baseline = select({});
    if (baseline.status !== "eligible") {
      throw new Error("expected_eligible");
    }
    const prior: ReferralPaymentReceipt = { identity: "receipt", enrollment: enrollment(), canonicalPaymentId: "p1", decision: baseline,
      rewardId: "r1", originalAward: baseline.award,
      cumulativeRevokeQuantity: 0,
      admissionFailure: null,
      admissionAttempted: true,
      reversalStatus: "none", createdAt: 1, updatedAt: 1, version: 1 };
    const result = selectReferralPayment({ enrollment: enrollment(), canonicalPaymentId: "p0", previous: [prior],
      history: { payments: [payment(), payment({ canonicalPaymentId: "p0", paidAt: 1 })], complete: true }, now: 1000 });
    expect(result).toEqual({ status: "review", code: "late_payment_order" });
  });

  it("uses cumulative refunds so split small refunds equal one combined refund", () => {
    const first = select({ payment: payment({ refundedEligibleMinor: 40 }) });
    const combined = select({ payment: payment({ refundedEligibleMinor: 100 }) });
    expect(first).toMatchObject({ award: { originalQuantity: 10, retainedQuantity: 9, revokeQuantity: 1 } });
    expect(combined).toMatchObject({ award: { originalQuantity: 10, retainedQuantity: 9, revokeQuantity: 1 } });
    expect(select({ payment: payment({ refundedEligibleMinor: 101 }) })).toMatchObject({ award: { retainedQuantity: 8, revokeQuantity: 2 } });
  });

  it("keeps a capped ratio unchanged until remaining cash falls below the cap", () => {
    expect(select({ payment: payment({ eligibleCashMinor: 5000, refundedEligibleMinor: 1000 }) }))
      .toMatchObject({ award: { originalQuantity: 20, retainedQuantity: 20, revokeQuantity: 0 } });
  });

  it("waits from the actual payment time and applies the exclusive payment deadline", () => {
    const locked = enrollment({ waitingSeconds: 2 });
    expect(select({ enrollment: locked, now: 2099 })).toMatchObject({ status: "waiting", award: { availableAt: 2100 } });
    expect(select({ enrollment: locked, now: 2100 })).toMatchObject({ status: "eligible" });
    expect(select({ payment: payment({ paidAt: locked.paymentsUntil }) })).toEqual({ status: "ineligible", code: "outside_terms" });
  });

  it("refuses ambiguous allocations, currencies, duplicate identities and unknown discount use", () => {
    expect(select({ payment: payment({ completeness: "review" }) })).toEqual({ status: "review", code: "unknown_amount" });
    expect(select({ payment: payment({ currency: "jpy" }) })).toEqual({ status: "review", code: "currency_mismatch" });
    expect(select({ enrollment: enrollment({ combinesWithDiscount: false }), payment: payment({ hasDiscount: null }) }))
      .toEqual({ status: "review", code: "unknown_discount" });
    expect(selectReferralPayment({ enrollment: enrollment(), canonicalPaymentId: "p1", history: {
      payments: [payment(), payment({ eligibleCashMinor: 500 })], complete: true,
    }, now: 1000 })).toEqual({ status: "review", code: "ambiguous_payment" });
  });

  it("cannot attribute a shared purchase or mixed eligible and ineligible products by assumption", () => {
    expect(select({ payment: payment({ workspaceId: "shared" }) })).toEqual({ status: "review", code: "scope_mismatch" });
    expect(select({ payment: payment({ productRefs: [{ id: "product", revision: 1 }, { id: "other", revision: 1 }] }) }))
      .toEqual({ status: "review", code: "unknown_amount" });
  });

  it("supports fixed packages and a cumulative proportional refund", () => {
    const fixed = enrollment();
    fixed.rule.reward = { kind: "fixed_package", terms: { packageRef: { id: "package", revision: 1 }, quantity: 3, budgetUnits: 3, delaySeconds: 0 } };
    expect(select({ enrollment: fixed, payment: payment({ refundedEligibleMinor: 334 }) }))
      .toMatchObject({ award: { originalQuantity: 3, retainedQuantity: 1, revokeQuantity: 2 } });
  });

  it("requires both the enrolled rebate and adopted discount to permit combining", () => {
    expect(select({ payment: payment({ hasDiscount: true, discountAllowsReferral: null }) }))
      .toEqual({ status: "review", code: "unknown_discount" });
    expect(select({ payment: payment({ hasDiscount: true, discountAllowsReferral: false }) }))
      .toEqual({ status: "ineligible", code: "discount_excluded" });
    expect(select({ payment: payment({ hasDiscount: true, discountAllowsReferral: true }) })).toMatchObject({ status: "eligible" });
    expect(select({ enrollment: enrollment({ combinesWithDiscount: false }), payment: payment({ hasDiscount: true, discountAllowsReferral: true }) }))
      .toEqual({ status: "ineligible", code: "discount_excluded" });
  });

  it("bounds dynamic core awards and never resets identity across campaign revisions", () => {
    const selected = select({});
    if (selected.status !== "eligible") {
      throw new Error("expected_eligible");
    }
    expect(validateReferralPaymentReward({ rule: enrollment().rule, reward: selected.award.terms })).toBe(true);
    expect(validateReferralPaymentReward({ rule: enrollment().rule, reward: { ...selected.award.terms, quantity: 21 } })).toBe(false);
    expect(validateReferralPaymentReward({ rule: enrollment().rule, reward: { ...selected.award.terms, budgetUnits: 1 } })).toBe(false);
    expect(referralPaymentIdentity({ enrollment: enrollment(), canonicalPaymentId: "p1" }))
      .toBe(referralPaymentIdentity({ enrollment: { ...enrollment(), campaignRevision: 2 }, canonicalPaymentId: "p1" }));
  });
});

function select(input: { payment?: ReferralPaymentEvidence; enrollment?: ReferralPaymentEnrollment; now?: number }) {
  return selectReferralPayment({ enrollment: input.enrollment ?? enrollment(), canonicalPaymentId: input.payment?.canonicalPaymentId ?? "p1",
    history: { payments: [input.payment ?? payment()], complete: true }, now: input.now ?? 1000 });
}

function enrollment(overrides: Partial<ReferralPaymentEnrollment["rule"]> = {}): ReferralPaymentEnrollment {
  return { enrollmentId: "e1", campaignId: "campaign", campaignRevision: 1, ruleKey: "rule", buyerUserId: "buyer", buyerWorkspaceId: "personal",
    target: { workspaceId: "referrer-personal", userId: "referrer" }, registeredAt: 0, startsAt: 0, paymentsUntil: 10000,
    providerScope: { provider: "stripe", accountId: "account", mode: "test" }, rule: { firstPayments: 3, paymentWindowSeconds: 10, waitingSeconds: 0,
      combinesWithDiscount: true, productRefs: [{ id: "product", revision: 1 }], reward: { kind: "amount_ratio", packageRef: { id: "package", revision: 1 },
        currency: "usd", quantityNumerator: 1, minorDenominator: 100, maximumQuantity: 20, budgetUnitsPerQuantity: 1 }, ...overrides } };
}

function payment(overrides: Partial<ReferralPaymentEvidence> = {}): ReferralPaymentEvidence {
  return { provider: "stripe", accountId: "account", mode: "test", canonicalPaymentId: "p1", buyerUserId: "buyer", workspaceId: "personal",
    productRefs: [{ id: "product", revision: 1 }], currency: "usd", eligibleCashMinor: 1000, refundedEligibleMinor: 0,
    hasDiscount: false, discountAllowsReferral: null, paidAt: 100, status: "paid", completeness: "complete", evidenceId: "snapshot", ...overrides };
}


describe("existing payment coverage continuation", () => {
  it("separates metadata-only refresh from a new financial decision without claiming complete history", () => {
    const state = continuityFixture();
    expect(selectContinuity(state)).toEqual({ status: "coverage_pending", identity: state.receipt.identity });
    expect(state.history.complete).toBe(false);
    expect(state.receipt.version).toBe(1);
  });

  it("requires complete provider history for a fresh payment even with the same positive evidence", () => {
    const state = continuityFixture();
    expect(selectReferralPayment({ enrollment: state.enrollment, canonicalPaymentId: "p1", history: state.history, previous: [], now: 1000 }))
      .toEqual({ status: "review", code: "incomplete_history" });
  });

  it.each(["missing_original", "missing_current", "truncated", "missing_observations", "wrong_original", "unlinked", "reviewed", "changed_terms"] as const)(
    "cannot preserve a commitment when proof is %s", (kind) => {
      const state = continuityFixture();
      if (kind === "missing_original") {
        state.history.continuation.original = null;
      } else if (kind === "missing_current") {
        state.history.continuation.current = null;
      } else if (kind === "truncated") {
        state.history.continuation.complete = false;
      } else if (kind === "missing_observations") {
        state.history.continuation.observations = [];
      } else if (kind === "wrong_original") {
        state.receipt.originalAward = { ...state.receipt.originalAward!, evidenceId: "another-reference" };
      } else if (kind === "unlinked") {
        state.receipt.rewardId = null;
      } else if (kind === "reviewed") {
        state.receipt.decision = { status: "review", code: "incomplete_history" };
      } else {
        state.enrollment = { ...state.enrollment, campaignRevision: state.enrollment.campaignRevision + 1 };
      }
      expect(selectContinuity(state)).toEqual({ status: "review", code: "incomplete_history" });
    },
  );

  it.each([
    { field: "source", change: { source: "legacy_subscription" } },
    { field: "purchase", change: { purchaseId: "different-purchase" } },
    { field: "customer", change: { customerId: "different-customer" } },
    { field: "subscription", change: { subscriptionId: "different-subscription" } },
    { field: "checkout", change: { checkoutSessionId: "different-session" } },
    { field: "invoice", change: { invoiceId: "different-invoice" } },
    { field: "intent", change: { paymentIntentIds: ["different-intent"] } },
    { field: "charge", change: { chargeIds: ["different-charge"] } },
    { field: "buyer", change: { buyerId: "different-buyer" } },
    { field: "workspace", change: { target: { workspaceId: "different-workspace" } } },
    { field: "paid time", change: { paidAt: 101 } },
    { field: "currency", change: { currency: "jpy" } },
    { field: "cash", change: { eligibleCashMinor: 1001 } },
    { field: "refund", change: { refundedMinor: 100, eligibleRefundedMinor: 100 } },
    { field: "dispute", change: { disputed: true, disputeIds: ["dispute"] } },
    { field: "discount identity", change: { discounts: [{ discountId: "discount", couponId: "coupon", promotionCodeId: "code", amountMinor: 0 }] } },
    { field: "line quantity", change: { lines: [{ ...nativePayment().lines[0], quantity: 2 }] } },
    { field: "line price", change: { lines: [{ ...nativePayment().lines[0], priceId: "different-price" }] } },
  ] satisfies { field: string; change: Partial<TrustedPaymentSnapshot> }[])("never treats a changed $field as observation freshness", ({ change }) => {
    const state = continuityFixture();
    const current = { ...state.history.continuation.current!, ...change };
    state.history.continuation.current = current;
    state.history.continuation.observations.push(current);
    state.history.payments = [toReferralEvidence(current)];
    expect(selectContinuity(state).status).not.toBe("coverage_pending");
  });

  it.each(["earlier", "same_time_identity"] as const)("known %s ordering conflicts stop during scanning", (kind) => {
    const state = continuityFixture();
    state.history.payments.push(payment({ canonicalPaymentId: "p0", paidAt: kind === "earlier" ? 50 : 100 }));
    expect(selectContinuity(state)).toEqual({ status: "review", code: "late_payment_order" });
  });

  it("does not forget an intervening settled identity conflict after a later same-money refresh", () => {
    const state = continuityFixture();
    state.history.continuation.observations.push({ ...state.history.continuation.original!, eventId: "intervening", customerId: "other" });
    expect(selectContinuity(state)).toEqual({ status: "review", code: "incomplete_history" });
  });

  it("retains settled-first semantics for a delayed nonpaid attempt", () => {
    const state = continuityFixture();
    state.history.continuation.observations.push({ ...state.history.continuation.original!, eventId: "late-failure", state: "failed", paidAt: null,
      eligibleCashMinor: null, eligibleRefundedMinor: null, completeness: "review", reviewReasons: ["unsettled_attempt"] });
    expect(selectContinuity(state)).toMatchObject({ status: "coverage_pending" });
  });
});

function selectContinuity(state: ReturnType<typeof continuityFixture>) {
  return selectReferralPayment({ enrollment: state.enrollment, canonicalPaymentId: "p1", history: state.history, previous: [state.receipt], now: 1000 });
}

function continuityFixture() {
  const enrolled = enrollment();
  const original = nativePayment();
  const current = { ...original, eventId: "history-refresh", observedAt: 900, eventCreatedAt: 800 };
  const decision = selectReferralPayment({ enrollment: enrolled, canonicalPaymentId: "p1", history: { payments: [toReferralEvidence(original)], complete: true }, now: 1000 });
  if (decision.status !== "eligible") {
    throw new Error("continuity_fixture_requires_original_award");
  }
  const receipt: ReferralPaymentReceipt = { identity: decision.award.identity, enrollment: enrolled, canonicalPaymentId: "p1", decision,
    originalAward: decision.award, cumulativeRevokeQuantity: 0, admissionFailure: null, admissionAttempted: true, rewardId: "original-reward",
    reversalStatus: "none", createdAt: 200, updatedAt: 200, version: 1 };
  const history: ReferralPaymentHistory & { continuation: NonNullable<ReferralPaymentHistory["continuation"]> } = {
    payments: [toReferralEvidence(current)], complete: false, continuation: { original, current, observations: [original, current], complete: true },
  };
  return { enrollment: enrolled, receipt, history };
}

function nativePayment(): TrustedPaymentSnapshot {
  return { provider: "stripe", accountId: "account", mode: "test", paymentId: "p1", eventId: "original", eventCreatedAt: 100, observedAt: 100,
    source: "native_checkout", purchaseId: "purchase", customerId: "customer", subscriptionId: "subscription", checkoutSessionId: "session", invoiceId: "invoice",
    paymentIntentIds: ["intent"], chargeIds: ["charge"], buyerId: "buyer", target: { workspaceId: "personal" }, productRefs: [{ id: "product", revision: 1 }],
    state: "paid", paidAt: 100, currency: "usd", grossMinor: 1000, discountMinor: 0, taxMinor: 0, totalMinor: 1000, creditMinor: 0, cashPaidMinor: 1000,
    eligibleCashMinor: 1000, refundedMinor: 0, eligibleRefundedMinor: 0, refundAllocation: "none", disputed: false, disputeIds: [],
    lines: [{ lineId: "line", productId: "provider-product", priceId: "price", quantity: 1, grossMinor: 1000, discountMinor: 0, taxMinor: 0, totalMinor: 1000 }],
    discounts: [], discountAllowsReferral: true, refunds: [], completeness: "complete", reviewReasons: [] };
}
