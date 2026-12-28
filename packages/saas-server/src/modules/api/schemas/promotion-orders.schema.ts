/** @aiPurpose Describe frozen checkout expectations separately from actual per-payment monetary facts. */
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { isoDateSchema } from "./common.schema.ts";

const amount = z.number().int().nullable();

/** @aiPurpose Preserve known zero, unknown amounts and recurring payment identity without a fabricated order total. @aiUsage Embed as orderFacts in an authorized Billing purchase response. */
export const promotionOrderFactsResponseSchema = z.object({
  purchaseId: z.string(),
  expected: z.object({
    currency: z.string(), grossMinor: z.number().int(), discountMinor: z.number().int(), totalBeforeTaxMinor: z.number().int(),
    couponId: z.string(), promotionCodeId: z.string().nullable(),
  }).nullable(),
  payments: z.array(z.object({
    paymentId: z.string(), state: z.enum(["pending", "paid", "free", "failed"]), paidAt: isoDateSchema.nullable(),
    currency: z.string().nullable(), grossMinor: amount, discountMinor: amount, taxMinor: amount, totalMinor: amount,
    creditMinor: amount, cashPaidMinor: amount, refundedMinor: amount, disputed: z.boolean(),
    discountState: z.enum(["unrecorded", "none", "applied", "review"]),
    comparison: z.enum(["unrecorded", "match", "mismatch", "not_comparable"]),
    completeness: z.enum(["complete", "review"]),
    discounts: z.array(z.object({ discountId: z.string().nullable(), couponId: z.string().nullable(), promotionCodeId: z.string().nullable(), amountMinor: amount })),
  })),
  completeness: z.enum(["unrecorded", "complete", "review"]),
});
