import { describe, expect, it } from "vitest";

import { policyFixture, purchaseFixture } from "../../catalog/fixtures";
import { commercePurchaseSourceKey, commerceRefundSourceKey, parseCommerceRecoveryCursor, selectAnalyticsTransaction, selectCommercePurchase, selectCommerceRefunds, selectSubscriptionStatusChange } from "./selectors";

describe("commerce analytics selectors", () => {
  it("aggregates invoice lines under one stable transaction and source key", () => {
    const purchase = purchaseFixture();
    const selection = selectCommercePurchase({ source: "native_purchase", ...purchase });

    expect(selection).toMatchObject({
      sourceKey: "commerce:purchase:store_live:invoice:in_confirmed001",
      event: {
        name: "purchase",
        params: {
          transaction_id: "store_live:invoice:in_confirmed001",
          items: [
            { item_id: "starter-monthly", quantity: 1, price: 20 },
            { item_id: "extra-storage", quantity: 2, price: 5 },
          ],
          value: 30,
          tax: 3,
        },
      },
    });
    expect(selectAnalyticsTransaction({
      namespace: "store_live", kind: "subscription", invoiceId: "in_confirmed001", paymentIntentId: "pi_ignored001",
    })).toEqual({ namespace: "store_live", kind: "invoice", id: "in_confirmed001" });
    expect(selectAnalyticsTransaction({ namespace: "store_live", kind: "subscription", paymentIntentId: "pi_ignored001" })).toBeNull();
    expect(selectAnalyticsTransaction({ namespace: "store_live", kind: "one_time", paymentIntentId: "pi_confirmed001" }))
      .toEqual({ namespace: "store_live", kind: "payment_intent", id: "pi_confirmed001" });
    expect(commercePurchaseSourceKey(purchase.transaction)).toBe(selection.sourceKey);
  });

  it("normalizes duplicate and out-of-order invoice lines deterministically", () => {
    const purchase = purchaseFixture();
    const reversed = [...purchase.lines].reverse();
    const selection = selectCommercePurchase({
      source: "native_purchase",
      ...purchase,
      lines: [...reversed, purchase.lines[0]],
    });

    expect(selection).toEqual(selectCommercePurchase({ source: "native_purchase", ...purchase }));
    expect(selectCommercePurchase({
      source: "native_purchase", ...purchase,
      lines: [...purchase.lines, { ...purchase.lines[0], netAmountMinor: 1999 }],
    })).toEqual({ event: null, reason: "purchase_facts_incomplete" });
  });

  it("does not call zero-amount or non-native subscription facts purchases", () => {
    const purchase = purchaseFixture();
    expect(selectCommercePurchase({ source: "native_purchase", ...purchase, paidAmountMinor: 0 }))
      .toEqual({ event: null, reason: "zero_payment" });
    expect(selectCommercePurchase({ source: "native_purchase", ...purchase, status: "pending" }))
      .toEqual({ event: null, reason: "payment_not_confirmed" });
    expect(selectCommercePurchase({ source: "legacy_subscription", ...purchase }))
      .toEqual({ event: null, reason: "legacy_subscription_source" });
  });

  it("keeps partial refund source keys distinct and collapses provider replay", () => {
    const transaction = { namespace: "store_live", kind: "invoice" as const, id: "in_confirmed001" };
    const refunds = selectCommerceRefunds({
      source: "native_purchase",
      transaction,
      currency: "USD",
      refunds: [
        { id: "re_first001", status: "pending", amountMinor: 500, occurredAt: 1200 },
        { id: "re_second001", status: "succeeded", amountMinor: 700, occurredAt: 1300 },
        { id: "re_first001", status: "succeeded", amountMinor: 500, occurredAt: 1200 },
        { id: "re_first001", status: "succeeded", amountMinor: 500, occurredAt: 1200 },
      ],
      policy: policyFixture(),
    });

    expect(refunds).toHaveLength(2);
    expect(refunds.map(({ sourceKey }) => sourceKey)).toEqual([
      "commerce:refund:store_live:invoice:in_confirmed001:re_first001",
      "commerce:refund:store_live:invoice:in_confirmed001:re_second001",
    ]);
    expect(refunds[0].event).toEqual({
      name: "refund",
      params: { transaction_id: "store_live:invoice:in_confirmed001", currency: "USD" },
    });
    expect(commerceRefundSourceKey({ transaction, refundId: "re_first001" })).toBe(refunds[0].sourceKey);
    expect(commerceRefundSourceKey({ transaction, refundId: "evt_not_refund" })).toBeNull();
  });

  it("rejects conflicting refund snapshots and ignores zero, unsuccessful, and legacy refunds", () => {
    const base = {
      transaction: { namespace: "store_live", kind: "payment_intent" as const, id: "pi_001" },
      currency: "USD",
      policy: policyFixture(),
    };
    expect(selectCommerceRefunds({
      source: "native_purchase", ...base,
      refunds: [
        { id: "re_001", status: "succeeded", amountMinor: 500, occurredAt: 1 },
        { id: "re_001", status: "succeeded", amountMinor: 600, occurredAt: 1 },
      ],
    })).toEqual([]);
    expect(selectCommerceRefunds({
      source: "native_purchase", ...base,
      refunds: [
        { id: "re_zero", status: "succeeded", amountMinor: 0, occurredAt: 1 },
        { id: "re_failed", status: "failed", amountMinor: 500, occurredAt: 2 },
      ],
    })).toEqual([]);
    expect(selectCommerceRefunds({
      source: "legacy_subscription", ...base,
      refunds: [{ id: "re_legacy", status: "succeeded", amountMinor: 500, occurredAt: 1 }],
    })).toEqual([]);
  });

  it("records only real native subscription transitions", () => {
    const input = {
      source: "native_purchase" as const,
      subscriptionId: "sub_private_internal",
      eventId: "evt_001",
      previousStatus: "trialing" as const,
      status: "active" as const,
      confirmedTransition: true,
      itemId: "starter-monthly",
      occurredAt: 2000,
      policy: policyFixture(),
    };
    expect(selectSubscriptionStatusChange(input)).toEqual({
      event: { name: "subscription_status_changed", params: { subscription_status: "active", item_id: "starter-monthly" } },
      sourceKey: "commerce:subscription:sub_private_internal:evt_001",
      occurredAt: 2000,
    });
    expect(selectSubscriptionStatusChange({ ...input, previousStatus: "active" }))
      .toEqual({ event: null, reason: "status_unchanged" });
    expect(selectSubscriptionStatusChange({ ...input, confirmedTransition: false }))
      .toEqual({ event: null, reason: "status_unchanged" });
    expect(selectSubscriptionStatusChange({ ...input, source: "legacy_subscription" }))
      .toEqual({ event: null, reason: "legacy_subscription_source" });
  });

  it("accepts only bounded keyset recovery cursors", () => {
    expect(parseCommerceRecoveryCursor(JSON.stringify({ occurredAt: 1234, id: "bpf_abc" })))
      .toEqual({ occurredAt: 1234, id: "bpf_abc" });
    for (const value of [null, "", "not-json", "{}", "[]", JSON.stringify({ occurredAt: -1, id: "bpf_abc" }),
      JSON.stringify({ occurredAt: 1, id: "x".repeat(101) }), JSON.stringify({ occurredAt: 1.5, id: "abc" })]) {
      expect(parseCommerceRecoveryCursor(value)).toBeNull();
    }
  });
});
