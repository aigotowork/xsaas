/** @aiPurpose Regression coverage for cash, discounts, refunds, zero payments and reversal ordering. */
import { describe, expect, test } from "vitest";
import type Stripe from "stripe";
import { stripeCheckoutSession, stripeInvoice } from "@xsaas/app/tests/fixtures/stripe-money.ts";
import { canonicalPaymentId, normalizeCheckoutPayment, normalizeInvoicePayment, type CashEvidence, type PaymentOwner } from "./normalize";
import { mergePaymentSnapshots, selectPaymentReversal } from "./summary";
import type { PaymentFact } from "../contracts";
import type { CheckoutDiscountSnapshot } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";

const scope = { provider: "stripe", accountId: "acct_fixture", mode: "test" } as const;
const owner: PaymentOwner = { source: "native_checkout", target: { workspaceId: "workspace_fixture" }, buyerId: "buyer_fixture",
  purchaseId: "purchase_fixture", productRefs: [{ id: "product_fixture", revision: 1 }] };

describe("trusted monetary facts", () => {
  test("canonical invoice identity is independent of webhook event, line, and checkout", () => {
    const first = invoiceSnapshot();
    const second = invoiceSnapshot({ eventId: "event_second" });
    expect(first.paymentId).toBe(second.paymentId);
    expect(first.paymentId).not.toBe(canonicalPaymentId({ scope: { ...scope, mode: "live" }, kind: "invoice", id: "in_fixture" }));
    expect(first).toMatchObject({ completeness: "complete", eligibleCashMinor: 1000, eligibleRefundedMinor: 0, state: "paid", paidAt: 100_000 });
  });

  test("actual discounts preserve Discount, Coupon and PromotionCode identities", () => {
    const discount = { id: "di_fixture", object: "discount", source: { type: "coupon", coupon: "coupon_fixture" }, promotion_code: "promo_fixture" } as Stripe.Discount;
    const snapshot = invoiceSnapshot({ invoice: invoice({ total: 800, amount_paid: 800, discounts: [discount],
      total_discount_amounts: [{ amount: 200, discount }] }),
    lines: [line({ discount_amounts: [{ amount: 200, discount }] })], cash: cash({ cashPaidMinor: 800 }) });
    expect(snapshot).toMatchObject({ completeness: "complete", grossMinor: 1000, discountMinor: 200, eligibleCashMinor: 800 });
    expect(snapshot.discounts).toEqual([{ discountId: "di_fixture", couponId: "coupon_fixture", promotionCodeId: "promo_fixture", amountMinor: 200 }]);
  });

  test("unexpanded discounts require review instead of treating missing Coupon as no discount", () => {
    const snapshot = invoiceSnapshot({ invoice: invoice({ discounts: ["di_unknown"] }) });
    expect(snapshot.reviewReasons).toContain("discount_identity_incomplete");
    expect(snapshot.eligibleCashMinor).toBeNull();
  });

  test("exclusive tax is recorded and excluded from eligible cash", () => {
    const snapshot = invoiceSnapshot({ invoice: invoice({ total: 1100, amount_paid: 1100, total_taxes: [{ amount: 100 }] as Stripe.Invoice.TotalTax[] }),
      lines: [line({ taxes: [{ amount: 100 }] as Stripe.InvoiceLineItem.Tax[] })], cash: cash({ cashPaidMinor: 1100 }) });
    expect(snapshot).toMatchObject({ completeness: "complete", taxMinor: 100, eligibleCashMinor: 1000 });
  });

  test("credit balance, proration, unknown cash and line currency drift cannot produce cash eligibility", () => {
    const snapshots = [
      invoiceSnapshot({ invoice: invoice({ starting_balance: -500, amount_paid: 500 }), cash: cash({ cashPaidMinor: 500 }) }),
      invoiceSnapshot({ lines: [line({ amount: -100 })] }),
      invoiceSnapshot({ cash: cash({ cashPaidMinor: null }) }),
      invoiceSnapshot({ cash: cash({ reviewReasons: ["refund_pending"] }) }),
      invoiceSnapshot({ lines: [line({ currency: "eur" })] }),
      invoiceSnapshot({ complete: false }),
    ];
    for (const snapshot of snapshots) {
      expect(snapshot.completeness).toBe("review");
      expect(snapshot.eligibleCashMinor).toBeNull();
    }
  });

  test("partial tax refund and multiple-line allocation require review; full refund is exact", () => {
    const taxed = { invoice: invoice({ total: 1100, amount_paid: 1100, total_taxes: [{ amount: 100 }] as Stripe.Invoice.TotalTax[] }),
      lines: [line({ taxes: [{ amount: 100 }] as Stripe.InvoiceLineItem.Tax[] })] };
    const partial = invoiceSnapshot({ ...taxed, cash: cash({ cashPaidMinor: 1100, refundedMinor: 200 }) });
    expect(partial).toMatchObject({ completeness: "review", refundAllocation: "review", eligibleRefundedMinor: null });
    const full = invoiceSnapshot({ ...taxed, cash: cash({ cashPaidMinor: 1100, refundedMinor: 1100 }) });
    expect(full).toMatchObject({ completeness: "complete", refundAllocation: "full", eligibleRefundedMinor: 1000 });
    const multiple = invoiceSnapshot({ lines: [line({ subtotal: 500 }), line({ id: "il_other", subtotal: 500 })], cash: cash({ refundedMinor: 100 }) });
    expect(multiple.reviewReasons).toContain("refund_allocation_unknown");
    expect(invoiceSnapshot({ cash: cash({ refundedMinor: 100 }) })).toMatchObject({ refundAllocation: "single_line", eligibleRefundedMinor: 100 });
  });

  test("zero completed Checkout fulfills separately from paid cash", () => {
    const snapshot = checkoutSnapshot({ session: session({ payment_status: "no_payment_required", amount_subtotal: 0, amount_total: 0, payment_intent: null }),
      lines: [checkoutLine({ amount_subtotal: 0, amount_total: 0 })], cash: cash({ cashPaidMinor: 0, paymentIntentIds: [], chargeIds: [] }) });
    expect(snapshot).toMatchObject({ state: "free", cashPaidMinor: 0, eligibleCashMinor: 0, completeness: "complete" });
    expect(checkoutSnapshot({ session: session({ payment_status: "no_payment_required" }) }).state).toBe("pending");
  });

  test.each([0, 1, 1000, null])("free Checkout reconciles cash evidence %s against its zero total", (cashPaidMinor) => {
    const snapshot = checkoutSnapshot({ session: session({ payment_status: "no_payment_required", amount_subtotal: 0, amount_total: 0, payment_intent: null }),
      lines: [checkoutLine({ amount_subtotal: 0, amount_total: 0 })], cash: cash({ cashPaidMinor, paymentIntentIds: [], chargeIds: [] }) });
    expect(snapshot).toMatchObject({ state: "free", cashPaidMinor,
      completeness: cashPaidMinor === 0 ? "complete" : "review", eligibleCashMinor: cashPaidMinor === 0 ? 0 : null });
    if (cashPaidMinor !== 0) {
      expect(snapshot.reviewReasons).toContain("checkout_cash_reconciliation");
    }
  });

  test("async unpaid completion and failure stay distinct from later signed success", () => {
    const pending = checkoutSnapshot({ session: session({ payment_status: "unpaid" }), cash: cash({ cashPaidMinor: 0 }) });
    const failed = checkoutSnapshot({ session: session({ payment_status: "unpaid" }), cash: cash({ cashPaidMinor: 0 }), failed: true });
    const paid = checkoutSnapshot();
    expect([pending.state, failed.state, paid.state]).toEqual(["pending", "failed", "paid"]);
    expect(pending.paymentId).toBe(paid.paymentId);
    expect(mergePaymentSnapshots({ snapshots: [paid, { ...pending, observedAt: 900_000 }], complete: true })?.state).toBe("paid");
  });

  test.each(["failed", "pending"] as const)("a signed %s invoice observation cannot inherit later provider settlement", (unsettledState) => {
    const observation = invoiceSnapshot({ unsettledState });
    expect(observation).toMatchObject({ state: unsettledState, paidAt: null, cashPaidMinor: 1000,
      eligibleCashMinor: null, eligibleRefundedMinor: null });
    const unpaid = invoiceSnapshot({ unsettledState, invoice: invoice({ status: "open", amount_paid: 0,
      status_transitions: { finalized_at: 100, paid_at: null, marked_uncollectible_at: null, voided_at: null } }),
    cash: cash({ cashPaidMinor: 0, paymentIntentIds: [], chargeIds: [] }) });
    expect(unpaid).toMatchObject({ state: unsettledState, paidAt: null, cashPaidMinor: 0, eligibleCashMinor: null });
  });

  test.each([false, true])("same-invoice failed/action/paid recovery stays settled across late replay; reverse=%s", (reverse) => {
    const failed = invoiceSnapshot({ eventId: "evt_failed", unsettledState: "failed", observedAt: 400_000 });
    const action = invoiceSnapshot({ eventId: "evt_action", unsettledState: "pending", observedAt: 500_000 });
    const paid = invoiceSnapshot({ eventId: "evt_paid", observedAt: 300_000 });
    const observations = reverse ? [action, paid, failed, failed] : [failed, failed, paid, action];
    expect(mergePaymentSnapshots({ snapshots: [failed, action], complete: true })?.state).toBe("failed");
    expect(mergePaymentSnapshots({ snapshots: observations, complete: true })).toMatchObject({ paymentId: paid.paymentId,
      invoiceId: paid.invoiceId, customerId: paid.customerId, subscriptionId: paid.subscriptionId, purchaseId: paid.purchaseId,
      state: "paid", paidAt: 100_000, completeness: "complete", reviewReasons: [], eligibleCashMinor: 1000 });
  });

  test.each([false, true])("an async failure survives pending observation replay; reverse delivery=%s", (reverse) => {
    const failed = checkoutSnapshot({ session: session({ payment_status: "unpaid" }), failed: true,
      cash: cash({ cashPaidMinor: 0 }), observedAt: 200_000 });
    const pending = checkoutSnapshot({ session: session({ payment_status: "unpaid" }), cash: cash({ cashPaidMinor: 0 }), observedAt: 300_000 });
    const snapshots = reverse ? [pending, failed] : [failed, pending];
    expect(mergePaymentSnapshots({ snapshots, complete: true })?.state).toBe("failed");
    const paid = checkoutSnapshot({ observedAt: 400_000 });
    expect(mergePaymentSnapshots({ snapshots: [...snapshots, paid], complete: true })?.state).toBe("paid");
  });

  test("shared workspace attribution and historical Checkout paid time remain review", () => {
    expect(invoiceSnapshot({ owner: { ...owner, buyerId: null } }).reviewReasons).toContain("buyer_attribution_unproven");
    expect(checkoutSnapshot({ paidAt: null }).reviewReasons).toContain("paid_time_unknown");
    const legacy = invoiceSnapshot({ owner: { ...owner, source: "legacy_subscription", purchaseId: null } });
    expect(legacy).toMatchObject({ source: "legacy_subscription", completeness: "complete", eligibleCashMinor: 1000 });
    expect(invoiceSnapshot({ owner: { ...owner, source: "legacy_subscription", productRefs: [] } }).reviewReasons).toContain("legacy_product_mapping_unknown");
  });

  test("refund and dispute facts cannot regress on a later stale snapshot", () => {
    const paid = invoiceSnapshot();
    const reversed = invoiceSnapshot({ observedAt: 200_000, cash: cash({ refundedMinor: 500, disputed: true, disputeIds: ["dp_fixture"] }) });
    const summary = mergePaymentSnapshots({ snapshots: [reversed, { ...paid, observedAt: 300_000 }], complete: true });
    expect(summary).toMatchObject({ refundedMinor: 500, disputed: true, completeness: "review", eligibleCashMinor: null });
    expect(summary?.reviewReasons).toContain("refund_snapshot_out_of_order");
  });

  test("unsafe integers and unknown line totals require review", () => {
    expect(invoiceSnapshot({ cash: cash({ cashPaidMinor: Number.MAX_SAFE_INTEGER + 1 }) }).completeness).toBe("review");
    expect(invoiceSnapshot({ lines: [line({ subtotal: 800 })] }).reviewReasons).toContain("invoice_line_totals_unreconciled");
    expect(mergePaymentSnapshots({ snapshots: [invoiceSnapshot()], complete: false })?.completeness).toBe("review");
  });

  test.each([0, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER + 1, -1, 0.5])("cash minor-unit boundary %s preserves zero and rejects unsafe amounts", (amount) => {
    const valid = Number.isSafeInteger(amount) && amount >= 0;
    const snapshot = checkoutSnapshot({ session: session({ amount_subtotal: amount, amount_total: amount }),
      lines: [checkoutLine({ amount_subtotal: amount, amount_total: amount })], cash: cash({ cashPaidMinor: amount }) });
    expect(snapshot).toMatchObject({ state: "paid", cashPaidMinor: amount,
      completeness: valid ? "complete" : "review", eligibleCashMinor: valid ? amount : null });
    expect(snapshot.reviewReasons.includes("monetary_amount_incomplete")).toBe(!valid);
  });

  test("later full refunds supersede earlier review partials; proved disputes take precedence", () => {
    const partial = reversal({ eventId: "evt_partial", amount: 100, requiresReview: true });
    const full = reversal({ eventId: "evt_full", amount: 1000 });
    expect(selectPaymentReversal({ facts: [partial, full] })).toBe(full);
    const dispute = reversal({ eventId: "evt_dispute", amount: 1000, status: "disputed" });
    expect(selectPaymentReversal({ facts: [partial, full, dispute] })).toBe(dispute);
    expect(selectPaymentReversal({ facts: [dispute, full, partial] })).toBe(dispute);
    const latestStale = reversal({ eventId: "evt_stale", amount: 50, requiresReview: true, occurredAt: 500_000 });
    expect(selectPaymentReversal({ facts: [latestStale, partial] })).toBe(partial);
  });

  test("unchanged total cannot hide changed settled money or actual discount identities", () => {
    const original = invoiceSnapshot();
    for (const field of ["grossMinor", "discountMinor", "taxMinor", "creditMinor"] as const) {
      const changed = { ...original, [field]: (original[field] ?? 0) + 100, observedAt: 200_000 };
      expect(mergePaymentSnapshots({ snapshots: [original, changed], complete: true })?.reviewReasons).toContain("settled_snapshot_conflict");
    }
    const discounted = { ...original, discounts: [{ discountId: "di_fixture", couponId: "coupon_fixture", promotionCodeId: "promo_fixture", amountMinor: 100 }] };
    const changedCode = { ...discounted, observedAt: 200_000,
      discounts: [{ ...discounted.discounts[0], promotionCodeId: "promo_other" }] };
    expect(mergePaymentSnapshots({ snapshots: [discounted, changedCode], complete: true })?.reviewReasons).toContain("settled_snapshot_conflict");
    expect(mergePaymentSnapshots({ snapshots: [original, { ...original, paymentId: "different_payment" }], complete: true })?.reviewReasons).toContain("payment_identity_conflict");
  });

  test("discount referral consent comes from the exact frozen adopted discount", () => {
    const discount = { id: "di_fixture", object: "discount", source: { type: "coupon", coupon: "coupon_fixture" }, promotion_code: "promo_fixture" } as Stripe.Discount;
    const input = { invoice: invoice({ total: 800, amount_paid: 800, discounts: [discount], total_discount_amounts: [{ amount: 200, discount }] }),
      lines: [line({ discount_amounts: [{ amount: 200, discount }] })], cash: cash({ cashPaidMinor: 800 }) };
    expect(invoiceSnapshot().discountAllowsReferral).toBe(true);
    expect(invoiceSnapshot(input).discountAllowsReferral).toBeNull();
    const adopted = discountSnapshot();
    expect(invoiceSnapshot({ ...input, owner: { ...owner, discountSnapshot: adopted } }).discountAllowsReferral).toBe(true);
    expect(invoiceSnapshot({ ...input, owner: { ...owner, discountSnapshot: { ...adopted, combinesWithReferral: false } } }).discountAllowsReferral).toBe(false);
    expect(invoiceSnapshot({ ...input, owner: { ...owner, discountSnapshot: { ...adopted, promotionCodeId: "promo_other" } } }).discountAllowsReferral).toBeNull();
  });

  test("multiple signed paid receipts preserve the earliest established payment time", () => {
    const first = checkoutSnapshot();
    const later = checkoutSnapshot({ paidAt: 110_000, observedAt: 120_000 });
    expect(mergePaymentSnapshots({ snapshots: [later, first], complete: true })?.paidAt).toBe(first.paidAt);
  });
});

function invoiceSnapshot(overrides: Partial<Parameters<typeof normalizeInvoicePayment>[0]> = {}) {
  return normalizeInvoicePayment({ scope, owner, eventId: "evt_fixture", eventCreatedAt: 100_000, observedAt: 100_000,
    complete: true, invoice: invoice(), lines: [line()], cash: cash(), ...overrides });
}

function checkoutSnapshot(overrides: Partial<Parameters<typeof normalizeCheckoutPayment>[0]> = {}) {
  return normalizeCheckoutPayment({ scope, owner, eventId: "evt_fixture", eventCreatedAt: 100_000, observedAt: 100_000,
    complete: true, session: session(), lines: [checkoutLine()], cash: cash(), paidAt: 100_000, ...overrides });
}

function invoice(overrides: Partial<Stripe.Invoice> = {}): Stripe.Invoice {
  return stripeInvoice(overrides);
}

function line(overrides: Partial<Stripe.InvoiceLineItem> = {}): Stripe.InvoiceLineItem {
  return { id: "il_fixture", object: "line_item", amount: 1000, subtotal: 1000, currency: "usd", quantity: 1, quantity_decimal: "1",
    discount_amounts: [], taxes: [], discounts: [], pretax_credit_amounts: [], pricing: { price_details: { product: "prod_fixture", price: "price_fixture" } },
    parent: null, ...overrides } as Stripe.InvoiceLineItem;
}

function session(overrides: Partial<Stripe.Checkout.Session> = {}): Stripe.Checkout.Session {
  return stripeCheckoutSession(overrides);
}

function checkoutLine(overrides: Partial<Stripe.LineItem> = {}): Stripe.LineItem {
  return { id: "li_fixture", currency: "usd", quantity: 1, amount_subtotal: 1000, amount_total: 1000, amount_discount: 0, amount_tax: 0,
    price: { id: "price_fixture", product: "prod_fixture" }, ...overrides } as Stripe.LineItem;
}

function cash(overrides: Partial<CashEvidence> = {}): CashEvidence {
  return { cashPaidMinor: 1000, paymentIntentIds: ["pi_fixture"], chargeIds: ["ch_fixture"], refundedMinor: 0, refunds: [],
    disputed: false, disputeIds: [], reviewReasons: [], ...overrides };
}

function reversal({ eventId, amount, requiresReview = false, status = "refunded", occurredAt = 100_000 }: {
  eventId: string; amount: number; requiresReview?: boolean; status?: "refunded" | "disputed"; occurredAt?: number;
}): PaymentFact {
  return { ...scope, eventId, objectId: eventId, customerId: "cus_fixture", productId: "prod_fixture", priceId: "price_fixture",
    coverageKey: "coverage_fixture", quantity: 1, status, coverageStart: 1, coverageEnd: null, anchor: 1, occurredAt,
    reversal: { amountMinor: amount, totalMinor: 1000, requiresReview } };
}

function discountSnapshot(): CheckoutDiscountSnapshot {
  return { ...scope, actorId: "buyer_fixture", campaignId: "campaign_fixture", campaignRevision: 1, ruleKey: "rule_fixture", resourceId: "resource_fixture",
    couponId: "coupon_fixture", promotionCodeId: "promo_fixture", combinesWithReferral: true, campaignClaimLimit: 100, userClaimLimit: 1,
    productRef: owner.productRefs[0], productId: "prod_fixture", priceId: "price_fixture", interval: "month", quantity: 1, currency: "usd",
    baseAmountMinor: 1000, expectedDiscountMinor: 200, expectedTotalMinor: 800, admittedAt: 1, createBefore: 3_600_001 };
}
