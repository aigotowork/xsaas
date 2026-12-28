/** @aiPurpose Serialize authorized native order monetary facts without inferring missing provider amounts. */
import type { PurchaseOrderFacts } from "@xsaas/saas-server/modules/billing/commerce/orders/contracts.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { promotionOrderFactsResponseSchema } from "@xsaas/saas-server/modules/api/schemas/promotion-orders.schema.ts";

/** @aiPurpose Convert payment dates while preserving original expectation and distinct actual payments. @aiUsage The caller must authorize the purchase before loading its native orderFacts. */
export function promotionOrderFactsResponse(facts: PurchaseOrderFacts): z.output<typeof promotionOrderFactsResponseSchema> {
  return {
    purchaseId: facts.purchaseId,
    expected: facts.expected ? { currency: facts.expected.currency, grossMinor: facts.expected.grossMinor, discountMinor: facts.expected.discountMinor,
      totalBeforeTaxMinor: facts.expected.totalBeforeTaxMinor, couponId: facts.expected.couponId, promotionCodeId: facts.expected.promotionCodeId } : null,
    payments: facts.payments.map((payment) => ({
      paymentId: payment.paymentId, state: payment.state, paidAt: payment.paidAt === null ? null : new Date(payment.paidAt).toISOString(),
      currency: payment.currency, grossMinor: payment.grossMinor, discountMinor: payment.discountMinor, taxMinor: payment.taxMinor,
      totalMinor: payment.totalMinor, creditMinor: payment.creditMinor, cashPaidMinor: payment.cashPaidMinor, refundedMinor: payment.refundedMinor,
      disputed: payment.disputed, discountState: payment.discountState, comparison: payment.comparison, completeness: payment.completeness,
      discounts: payment.discounts.map((discount) => ({ discountId: discount.discountId, couponId: discount.couponId, promotionCodeId: discount.promotionCodeId, amountMinor: discount.amountMinor })),
    })),
    completeness: facts.completeness,
  };
}
