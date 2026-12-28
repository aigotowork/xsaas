/** @aiPurpose Bound customer promotion commands without accepting identity or clock overrides. */
import { trimmedString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { redeemPromotionCodeSchema } from "@xsaas/saas-server/modules/promotion/schemas/code.ts";
import { PROMOTION_CURSOR_MAX_LENGTH, PROMOTION_PAGE_MAX_SIZE } from "@xsaas/saas-server/modules/promotion/queries/pagination.ts";

/** @aiPurpose Validate a public rule selection. @aiUsage Identity, period, request key and time are server-derived. */
export const promotionCustomerCheckInSchema = z.strictObject({
  campaignId: idField(),
  ruleKey: idField(),
});

/** @aiPurpose Validate an explicit entitlement redemption. @aiUsage Referral and checkout codes retain their separate native purposes. */
export const promotionCustomerRedemptionSchema = redeemPromotionCodeSchema.omit({ now: true });

/** @aiPurpose Bound customer history and discovery pages. @aiUsage Cursors remain opaque and never select an account. */
export const promotionCustomerPageSchema = z.strictObject({
  limit: z.number().int().min(1).max(PROMOTION_PAGE_MAX_SIZE).optional(),
  cursor: trimmedString({ min: 1, max: PROMOTION_CURSOR_MAX_LENGTH }).optional(),
});

/** @aiPurpose Independently page the customer workspace's native collections. @aiUsage Each cursor belongs to its own stream. */
export const promotionCustomerOverviewSchema = z.strictObject({
  rewardCursor: promotionCustomerPageSchema.shape.cursor,
  referralCursor: promotionCustomerPageSchema.shape.cursor,
  checkInCursor: promotionCustomerPageSchema.shape.cursor,
});

export type PromotionCustomerCheckInInput = z.infer<typeof promotionCustomerCheckInSchema>;
export type PromotionCustomerRedemptionInput = z.infer<typeof promotionCustomerRedemptionSchema>;
export type PromotionCustomerPageInput = z.infer<typeof promotionCustomerPageSchema>;
export type PromotionCustomerOverviewInput = z.infer<typeof promotionCustomerOverviewSchema>;
