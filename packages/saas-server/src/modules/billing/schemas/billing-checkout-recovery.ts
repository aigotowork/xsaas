/** @aiPurpose Bound staff original-Checkout actions without accepting runtime, provider proof or actor authority. */
import { BAN_REASON_MAX_LENGTH, ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { billingTargetSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { minMaxString, trimmedString, z } from "@xsaas/saas-server/contracts/validation.ts";

const identity = minMaxString({ min: 1, max: ID_MAX_LENGTH });
export const checkoutRecoveryLookupSchema = z.strictObject({ purchaseId: identity, target: billingTargetSchema });
export const checkoutRecoveryInspectSchema = checkoutRecoveryLookupSchema.extend({ sessionId: identity.optional() });
export const checkoutLinkRecoverySchema = checkoutRecoveryLookupSchema.extend({
  sessionId: identity, requestKey: identity, reason: trimmedString({ min: 1, max: BAN_REASON_MAX_LENGTH }),
});
export const checkoutRecoveryReasonSchema = checkoutLinkRecoverySchema.pick({ reason: true });
export type CheckoutLinkRecoveryCommand = z.output<typeof checkoutLinkRecoverySchema>;
