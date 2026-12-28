/** @aiPurpose Keep unrecorded history distinct from known zero and separate recurring payment facts. */
import { expect, test } from "vitest";
import type { PurchaseOrderFacts, PurchaseOrderPayment } from "@xsaas/saas-server/modules/billing/commerce/orders/contracts.ts";
import { promotionOrderFactsResponseSchema } from "@xsaas/saas-server/modules/api/schemas/promotion-orders.schema.ts";
import { promotionOrderFactsResponse } from "./promotion-order-response";

test("unrecorded history does not invent a no-discount order", () => {
  const facts: PurchaseOrderFacts = { purchaseId: "purchase-1", expected: null, payments: [], completeness: "unrecorded" };
  expect(promotionOrderFactsResponseSchema.parse(promotionOrderFactsResponse(facts))).toEqual(facts);
});

test("original expectation and known zero remain separate from unknown renewal amounts", () => {
  const payment: PurchaseOrderPayment = {
    paymentId: "invoice-1", state: "paid", paidAt: 1_800_000_000_000, currency: "usd",
    grossMinor: 1000, discountMinor: 0, taxMinor: 100, totalMinor: 1100, creditMinor: 0,
    cashPaidMinor: 1100, refundedMinor: 0, disputed: false, discountState: "none", comparison: "mismatch", completeness: "complete", discounts: [],
  };
  const facts: PurchaseOrderFacts = {
    purchaseId: "purchase-1", expected: { currency: "usd", grossMinor: 1000, discountMinor: 300, totalBeforeTaxMinor: 700, couponId: "coupon-1", promotionCodeId: null },
    payments: [payment, { ...payment, paymentId: "invoice-2", paidAt: null, discountMinor: null, discountState: "unrecorded", comparison: "not_comparable", completeness: "review" }],
    completeness: "review",
  };
  const result = promotionOrderFactsResponse(facts);
  expect(promotionOrderFactsResponseSchema.parse(result)).toMatchObject({
    expected: { discountMinor: 300, totalBeforeTaxMinor: 700 },
    payments: [{ paymentId: "invoice-1", discountMinor: 0, comparison: "mismatch" }, { paymentId: "invoice-2", discountMinor: null, comparison: "not_comparable" }],
  });
  expect(result.payments[0]?.paidAt).toBe(new Date(payment.paidAt ?? 0).toISOString());
  expect(result).not.toHaveProperty("totalMinor");
});
