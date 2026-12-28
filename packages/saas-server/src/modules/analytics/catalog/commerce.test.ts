import { describe, expect, it } from "vitest";

import { ANALYTICS_LIMITS, type AnalyticsTransaction } from "../contracts";
import { analyticsTransactionId, mapAnalyticsPurchase, mapAnalyticsRefund } from "./commerce";
import { purchaseFixture } from "./fixtures";

describe("canonical economic transaction projection", () => {
  it("aggregates complete invoice lines and exact duplicate sources once, independent of order", () => {
    const input = purchaseFixture();
    const expected = mapAnalyticsPurchase(input);
    expect(expected).toEqual({ name: "purchase", params: {
      transaction_id: "store_live:invoice:in_confirmed001", currency: "USD", value: 30, tax: 3, coupon: "launch", app_locale: "en",
      items: [{ item_id: "starter-monthly", item_name: "Starter monthly", item_category: "subscription", quantity: 1, price: 20 }, { item_id: "extra-storage", item_name: "Extra storage", item_category: "addon", quantity: 2, price: 5 }],
    } });
    expect(mapAnalyticsPurchase({ ...input, lines: [...input.lines].reverse().concat(input.lines[0]) })).toEqual(expected);
    expect(JSON.stringify(expected)).not.toContain("line_a");
  });

  it("refuses missing invoice lines and conflicting copies of one line", () => {
    const input = purchaseFixture();
    expect(mapAnalyticsPurchase({ ...input, complete: false })).toBeNull();
    expect(mapAnalyticsPurchase({ ...input, lines: [] })).toBeNull();
    expect(mapAnalyticsPurchase({ ...input, lines: [...input.lines, { ...input.lines[0], quantity: 2 }] })).toBeNull();
    expect(mapAnalyticsPurchase({ ...input, lines: Array.from({ length: ANALYTICS_LIMITS.items + 1 }, () => input.lines[0]) })).toBeNull();
  });

  it.each(["pending", "canceled", "refunded", "disputed"] as const)("does not turn %s into purchase", (status) => {
    expect(mapAnalyticsPurchase({ ...purchaseFixture(), status })).toBeNull();
  });

  it.each([0, -1, 0.5, Infinity, Number.MAX_SAFE_INTEGER + 1])("requires real positive paid minor amount: %s", (paidAmountMinor) => {
    expect(mapAnalyticsPurchase({ ...purchaseFixture(), paidAmountMinor })).toBeNull();
  });

  it("omits all unverified monetary values rather than reporting list price as revenue", () => {
    const input = purchaseFixture();
    for (const patch of [{ amountsReconciled: false }, { paidAmountMinor: 9999 }, { taxMinor: -1 }, { lines: input.lines.map(({ netAmountMinor: __net, ...line }) => line) }]) {
      const event = mapAnalyticsPurchase({ ...input, ...patch });
      expect(event?.params).not.toHaveProperty("value");
      expect(event?.params).not.toHaveProperty("tax");
      expect(event?.params).not.toHaveProperty("coupon");
      expect(event?.params.items.every((item) => item.price === undefined)).toBe(true);
    }
  });

  it.each([["JPY", 0], ["USD", 2], ["KWD", 3]] as const)("uses the explicit %s minor-unit exponent", (currency, digits) => {
    const event = mapAnalyticsPurchase({ ...purchaseFixture(), currency });
    expect(event?.params.value).toBe(3000 / 10 ** digits);
    expect(event?.params.tax).toBe(300 / 10 ** digits);
  });

  it("retains reliable transaction total without rounding fractional minor-unit item prices", () => {
    const event = mapAnalyticsPurchase({ ...purchaseFixture(), paidAmountMinor: 100, taxMinor: 0, lines: [{ lineKey: "line_a", itemId: "starter-monthly", quantity: 3, netAmountMinor: 100 }] });
    expect(event?.params.value).toBe(1);
    expect(event?.params.items[0]).not.toHaveProperty("price");
  });

  it.each([
    { namespace: "store_live", kind: "invoice", id: "evt_notification" },
    { namespace: "acct_private", kind: "invoice", id: "in_001" },
    { namespace: "store_live", kind: "charge", id: "cus_private" },
    { namespace: "https://example.test", kind: "invoice", id: "in_001" },
  ])("refuses webhook/customer/account/URL transaction identity %#", (transaction) => {
    expect(analyticsTransactionId(transaction as AnalyticsTransaction)).toBeNull();
  });

  it("keeps invoice, standalone payment and renewal identities distinct and stable", () => {
    const base = purchaseFixture().transaction;
    expect(analyticsTransactionId(base)).toBe(analyticsTransactionId({ ...base }));
    expect(analyticsTransactionId({ namespace: "store_live", kind: "payment_intent", id: "pi_001" })).toBe("store_live:payment_intent:pi_001");
    expect(analyticsTransactionId({ ...base, id: "in_renewal002" })).not.toBe(analyticsTransactionId(base));
  });
});

describe("actual refund projection", () => {
  it("references the original transaction and reports only confirmed net refund value", () => {
    const input = purchaseFixture();
    expect(mapAnalyticsRefund({ transaction: input.transaction, status: "succeeded", refundedAmountMinor: 1100, netRefundMinor: 1000, currency: "USD", policy: input.policy })).toEqual({ name: "refund", params: { transaction_id: analyticsTransactionId(input.transaction), currency: "USD", value: 10 } });
    const event = mapAnalyticsRefund({ transaction: input.transaction, status: "succeeded", refundedAmountMinor: 1100, currency: "USD", policy: input.policy });
    expect(event?.params).not.toHaveProperty("value");
    expect(event?.params).not.toHaveProperty("items");
  });

  it.each(["pending", "failed", "canceled", "disputed"] as const)("excludes %s from actual refund", (status) => {
    const input = purchaseFixture();
    expect(mapAnalyticsRefund({ transaction: input.transaction, status, refundedAmountMinor: 100, currency: "USD", policy: input.policy })).toBeNull();
  });

  it("rejects refunds with unreliable item allocation or excess net amount", () => {
    const input = purchaseFixture();
    const refund = { transaction: input.transaction, status: "succeeded" as const, refundedAmountMinor: 3300, currency: "USD", policy: input.policy };
    expect(mapAnalyticsRefund({ ...refund, netRefundMinor: 3301 })).toBeNull();
    expect(mapAnalyticsRefund({ ...refund, lines: input.lines })).toBeNull();
    expect(mapAnalyticsRefund({ ...refund, complete: true, lines: input.lines, netRefundMinor: 2000 })).toBeNull();
    expect(mapAnalyticsRefund({ ...refund, complete: true, lines: input.lines, netRefundMinor: 3000 })?.params.items).toHaveLength(2);
    expect(mapAnalyticsRefund({ ...refund, complete: true, lines: input.lines, refundedAmountMinor: 1000 })).toBeNull();
    const noNetTotal = mapAnalyticsRefund({ ...refund, complete: true, lines: input.lines });
    expect(noNetTotal?.params.items?.every((item) => item.price === undefined)).toBe(true);
  });
});
