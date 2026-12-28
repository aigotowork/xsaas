/** @aiPurpose Customer order evidence for unknown history, exact amounts, privacy and bounded reads. */
import { expect, test, vi } from "vitest";
import type { Purchase } from "../contracts";
import type { TrustedPaymentSnapshot } from "../facts/contracts";
import type { PurchaseOrderSnapshotRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { createPurchaseOrderFactsReader } from "./reader";
import { selectPurchaseOrderFacts } from "./selector";

const NOW = 1_800_000_000_000;

test("missing historical facts stay unrecorded, while verified actual zero means no discount", () => {
  const historical = { ...purchase(), discountSnapshot: null };
  const missing = selectPurchaseOrderFacts({ purchase: historical, snapshots: [], complete: true });
  expect(missing).toEqual({ purchaseId: historical.id, expected: null, payments: [], completeness: "unrecorded" });
  const actual = selectPurchaseOrderFacts({ purchase: historical, snapshots: [payment({ discountMinor: 0, discounts: [], totalMinor: 11000, cashPaidMinor: 11000 })], complete: true });
  expect(actual.expected).toBeNull();
  expect(actual.payments[0]).toMatchObject({ discountMinor: 0, discountState: "none", comparison: "unrecorded", completeness: "complete" });
});

test("expected initial subtotal, actual tax, credits, cash and refund remain separate", () => {
  const order = selectPurchaseOrderFacts({ purchase: purchase(), snapshots: [payment()], complete: true });
  expect(order.expected).toMatchObject({ currency: "USD", grossMinor: 10000, discountMinor: 2500, totalBeforeTaxMinor: 7500 });
  expect(order.payments[0]).toMatchObject({ grossMinor: 10000, discountMinor: 2500, taxMinor: 1000,
    totalMinor: 8500, creditMinor: 0, cashPaidMinor: 8500, refundedMinor: 0, discountState: "applied", comparison: "match" });
  expect(order.completeness).toBe("complete");
});

test("actual amount or discount identity mismatch stays visible as a review", () => {
  for (const changed of [payment({ discountMinor: 1000 }), payment({ discounts: [{ discountId: "di_other", couponId: "coupon_other", promotionCodeId: null, amountMinor: 2500 }] }),
    payment({ discounts: [{ discountId: "di_other", couponId: "coupon_expected", promotionCodeId: "promo_other", amountMinor: 2500 }] })]) {
    const order = selectPurchaseOrderFacts({ purchase: purchase(), snapshots: [changed], complete: true });
    expect(order.payments[0].comparison).toBe("mismatch");
    expect(order.payments[0].discountState).toBe("applied");
    expect(order.completeness).toBe("review");
  }
});

test("unknown or unsafe money is never replaced by zero or a purchase price", () => {
  const order = selectPurchaseOrderFacts({ purchase: purchase(), snapshots: [payment({ grossMinor: null, discountMinor: null,
    cashPaidMinor: Number.MAX_SAFE_INTEGER + 1, creditMinor: -1, completeness: "review", reviewReasons: ["monetary_amount_incomplete"] })], complete: true });
  expect(order.payments[0]).toMatchObject({ grossMinor: null, discountMinor: null, cashPaidMinor: null, creditMinor: null,
    discountState: "unrecorded", comparison: "not_comparable", completeness: "review" });
  expect(order.expected?.grossMinor).toBe(10000);
});

test("renewal invoices do not inherit the original checkout's expected discount", () => {
  const initial = payment();
  const renewal = payment({ paymentId: "payment_renewal", checkoutSessionId: null, invoiceId: "in_renewal", paidAt: NOW + 5000,
    discountMinor: 0, discounts: [], totalMinor: 11000, cashPaidMinor: 11000 });
  const order = selectPurchaseOrderFacts({ purchase: purchase(), snapshots: [initial, renewal], complete: true });
  expect(order.payments).toHaveLength(2);
  expect(order.payments[0]).toMatchObject({ paymentId: "payment_renewal", comparison: "not_comparable", discountState: "none" });
  expect(order.payments[1].comparison).toBe("match");
  expect(order).not.toHaveProperty("totalMinor");
  expect(order.completeness).toBe("complete");
});

test("economic payment replays merge once and cannot regress paid, cumulative refunds or disputes", () => {
  const reversed = payment({ observedAt: NOW + 100, refundedMinor: 4000, disputed: true, disputeIds: ["dp_private"], refunds: [
    { refundId: "re_private", chargeId: "ch_private", amountMinor: 4000, status: "succeeded", occurredAt: NOW + 100 },
  ] });
  const stale = payment({ state: "pending", observedAt: NOW + 200, paidAt: null });
  const order = selectPurchaseOrderFacts({ purchase: purchase(), snapshots: [payment(), reversed, stale], complete: true });
  expect(order.payments).toHaveLength(1);
  expect(order.payments[0]).toMatchObject({ state: "paid", refundedMinor: 4000, disputed: true, completeness: "review", comparison: "not_comparable" });
  expect(order.completeness).toBe("review");
});

test("conflicting settled discount components stay review even when cash and total agree", () => {
  const earlier = payment();
  const later = payment({ observedAt: NOW + 100, discountMinor: 2000, grossMinor: 9500,
    discounts: [{ discountId: "di_other", couponId: "coupon_other", promotionCodeId: null, amountMinor: 2000 }] });
  const order = selectPurchaseOrderFacts({ purchase: purchase(), snapshots: [earlier, later], complete: true });
  expect(order.payments).toHaveLength(1);
  expect(order.payments[0]).toMatchObject({ totalMinor: 8500, cashPaidMinor: 8500, discountMinor: 2000, completeness: "review", comparison: "not_comparable" });
  expect(order.completeness).toBe("review");
});

test("wrong account, mode, target, resource or legacy provenance cannot expose amounts", () => {
  const mismatches = [payment({ accountId: "acct_foreign" }), payment({ mode: "live" }), payment({ target: { workspaceId: "workspace_foreign" } }),
    payment({ target: { workspaceId: "workspace_order", resource: { kind: "document", id: "foreign" } } }), payment({ source: "legacy_subscription" })];
  for (const snapshot of mismatches) {
    const order = selectPurchaseOrderFacts({ purchase: purchase(), snapshots: [snapshot], complete: true });
    expect(order.payments).toEqual([]);
    expect(order.completeness).toBe("review");
  }
  const legacy = selectPurchaseOrderFacts({ purchase: purchase(), snapshots: [payment({ source: "legacy_subscription", purchaseId: null })], complete: true });
  expect(legacy.payments).toEqual([]);
  expect(legacy.completeness).toBe("unrecorded");
});

test("multi-line and mismatched product allocation suppress invoice-level amounts and identities", () => {
  const original = payment();
  for (const snapshot of [
    { ...original, lines: [...original.lines, { ...original.lines[0], lineId: "line_other", productId: "prod_other" }] },
    { ...original, lines: [{ ...original.lines[0], priceId: "price_other" }] },
    { ...original, lines: [{ ...original.lines[0], quantity: 2 }] },
    { ...original, productRefs: [{ id: "product_other", revision: 1 }] },
  ]) {
    const order = selectPurchaseOrderFacts({ purchase: purchase(), snapshots: [snapshot], complete: true });
    expect(order.payments[0]).toMatchObject({ grossMinor: null, discountMinor: null, taxMinor: null, totalMinor: null,
      creditMinor: null, cashPaidMinor: null, refundedMinor: null, discounts: [], completeness: "review" });
  }
});

test("a capped snapshot batch marks every result for review, including unseen purchases", async () => {
  const reader = createPurchaseOrderFactsReader({ repo: { async load() { return { snapshots: [payment()], complete: false }; } } });
  const orders = await reader.read({ purchases: [purchase(), { ...purchase(), id: "purchase_unseen" }] });
  expect(orders.get("purchase_order")!.completeness).toBe("review");
  expect(orders.get("purchase_order")!.payments[0].discountState).toBe("review");
  expect(orders.get("purchase_unseen")!.completeness).toBe("review");
  expect(orders.get("purchase_unseen")!.payments).toEqual([]);
});

test("corrupt expected scope, quantity, currency or arithmetic cannot become a preview", () => {
  const original = purchase();
  for (const discountSnapshot of [
    { ...original.discountSnapshot!, accountId: "acct_foreign" },
    { ...original.discountSnapshot!, quantity: 2 },
    { ...original.discountSnapshot!, currency: "eur" },
    { ...original.discountSnapshot!, expectedTotalMinor: 0 },
  ]) {
    const order = selectPurchaseOrderFacts({ purchase: { ...original, discountSnapshot }, snapshots: [payment()], complete: true });
    expect(order.expected).toBeNull();
    expect(order.payments[0].comparison).toBe("unrecorded");
    expect(order.completeness).toBe("review");
  }
});

test("a fully discounted free payment records actual zero cash without losing its discount", () => {
  const original = purchase();
  const freePurchase = { ...original, discountSnapshot: { ...original.discountSnapshot!, expectedDiscountMinor: 10000, expectedTotalMinor: 0 } };
  const free = payment({ state: "free", discountMinor: 10000, taxMinor: 0, totalMinor: 0, cashPaidMinor: 0,
    discounts: [{ discountId: "di_actual", couponId: "coupon_expected", promotionCodeId: null, amountMinor: 10000 }] });
  const order = selectPurchaseOrderFacts({ purchase: freePurchase, snapshots: [free], complete: true });
  expect(order.payments[0]).toMatchObject({ state: "free", cashPaidMinor: 0, discountState: "applied", comparison: "match" });
});

test("safe projection excludes raw event, buyer, customer, request, charge and review evidence", () => {
  const order = selectPurchaseOrderFacts({ purchase: purchase(), snapshots: [payment()], complete: true });
  const serialized = JSON.stringify(order);
  for (const secret of ["evt_private", "buyer_private", "cus_private", "request_private", "charge_private", "intent_private"]) {
    expect(serialized).not.toContain(secret);
  }
  expect(order.payments[0]).not.toHaveProperty("reviewReasons");
  expect(order.payments[0]).not.toHaveProperty("lines");
  expect(order.payments[0]).not.toHaveProperty("refunds");
});

test("one batch handles 100 purchase IDs without per-purchase store reads", async () => {
  const load = vi.fn<PurchaseOrderSnapshotRepo["load"]>(async () => ({ snapshots: [payment()], complete: true }));
  const reader = createPurchaseOrderFactsReader({ repo: { load } });
  const purchases = Array.from({ length: 100 }, (_, index) => ({ ...purchase(), id: index === 0 ? "purchase_order" : `purchase_${index}` }));
  const orders = await reader.read({ purchases });
  expect(load).toHaveBeenCalledTimes(1);
  expect(orders.size).toBe(100);
  expect(orders.get("purchase_order")!.payments).toHaveLength(1);
  expect(orders.get("purchase_99")!.completeness).toBe("unrecorded");
});

test("empty, duplicate and oversized batches do not issue store reads", async () => {
  const load = vi.fn<PurchaseOrderSnapshotRepo["load"]>(async () => ({ snapshots: [], complete: true }));
  const reader = createPurchaseOrderFactsReader({ repo: { load } });
  expect(await reader.read({ purchases: [] })).toEqual(new Map());
  await expect(reader.read({ purchases: [purchase(), purchase()] })).rejects.toThrow("purchase_order_duplicate_purchase");
  await expect(reader.read({ purchases: Array.from({ length: 101 }, (_, index) => ({ ...purchase(), id: `purchase_${index}` })) })).rejects.toThrow("purchase_order_batch_limit");
  expect(load).not.toHaveBeenCalled();
});

function purchase(): Purchase {
  return { id: "purchase_order", target: { workspaceId: "workspace_order" }, productRef: { id: "product_order", revision: 1 },
    binding: { provider: "stripe", accountId: "acct_order", mode: "test", productRef: { id: "product_order", revision: 1 }, productId: "prod_order", priceId: "price_order", verifiedPrice: { currency: "usd", amountMinor: 10000 } },
    quantity: 1, actorId: "buyer_private", requestKey: "request_private", createdAt: NOW, status: "paid", checkoutSessionId: "cs_order",
    checkoutUrl: null, customerId: "cus_private", subscriptionId: null, subscriptionItemId: null, cancelAt: null,
    discountSnapshot: { provider: "stripe", accountId: "acct_order", mode: "test", actorId: "buyer_private", campaignClaimLimit: 100, userClaimLimit: 1, campaignId: "campaign_order", campaignRevision: 1, ruleKey: "offer",
      resourceId: "resource_order", couponId: "coupon_expected", promotionCodeId: null, productRef: { id: "product_order", revision: 1 }, productId: "prod_order", priceId: "price_order",
      interval: null, quantity: 1, currency: "usd", baseAmountMinor: 10000, expectedDiscountMinor: 2500, expectedTotalMinor: 7500, admittedAt: NOW, createBefore: NOW + 3600000 } };
}

function payment(patch: Partial<TrustedPaymentSnapshot> = {}): TrustedPaymentSnapshot {
  return { provider: "stripe", accountId: "acct_order", mode: "test", paymentId: "payment_order", eventId: "evt_private", eventCreatedAt: NOW,
    observedAt: NOW, source: "native_checkout", purchaseId: "purchase_order", productRefs: [{ id: "product_order", revision: 1 }], target: { workspaceId: "workspace_order" },
    buyerId: "buyer_private", customerId: "cus_private", subscriptionId: null, checkoutSessionId: "cs_order", invoiceId: null,
    paymentIntentIds: ["intent_private"], chargeIds: ["charge_private"], state: "paid", paidAt: NOW,
    currency: "USD", grossMinor: 10000, discountMinor: 2500, taxMinor: 1000, totalMinor: 8500, creditMinor: 0,
    cashPaidMinor: 8500, eligibleCashMinor: 7500, refundedMinor: 0, eligibleRefundedMinor: 0, refundAllocation: "none", disputed: false, disputeIds: [],
    lines: [{ lineId: "line_order", productId: "prod_order", priceId: "price_order", quantity: 1, grossMinor: 10000, discountMinor: 2500, taxMinor: 1000, totalMinor: 8500 }],
    discounts: [{ discountId: "di_actual", couponId: "coupon_expected", promotionCodeId: null, amountMinor: 2500 }], refunds: [], completeness: "complete", reviewReasons: [], ...patch };
}
