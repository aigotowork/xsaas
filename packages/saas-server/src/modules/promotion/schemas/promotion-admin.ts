/** @aiPurpose Share bounded staff commands between Promotion forms, actions and the admin API. */
import { trimmedString, validationKey, z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { normalizeDiscountResourceTerms } from "@xsaas/saas-server/modules/promotion/discounts/resources/policy.ts";
import { DISCOUNT_RESOURCE_LIMITS } from "@xsaas/saas-server/modules/promotion/discounts/resources/limits.ts";
import type { DiscountResourceTerms } from "@xsaas/saas-server/modules/promotion/discounts/resources/contracts.ts";
import { createPromotionCodeBatchSchema, getPromotionCodeBatchSchema, getPromotionCodeSchema, listPromotionCodeBatchesSchema, listPromotionCodesSchema } from "@xsaas/saas-server/modules/promotion/schemas/code.ts";
import { createPromotionCampaignSchema, updatePromotionCampaignSchema, publishPromotionCampaignSchema, setPromotionCampaignStateSchema, getPromotionCampaignSchema, promotionCampaignTermsSchema, promotionCampaignPageSchema, promotionVersionSchema, promotionTimestampSchema } from "@xsaas/saas-server/modules/promotion/schemas/campaign.ts";

export const adminPromotionTermsSchema = promotionCampaignTermsSchema;
export const adminPromotionCreateSchema = createPromotionCampaignSchema.omit({ now: true });
export const adminPromotionUpdateSchema = updatePromotionCampaignSchema.omit({ now: true });
export const adminPromotionPublishSchema = publishPromotionCampaignSchema.omit({ now: true });
export const adminPromotionStateSchema = setPromotionCampaignStateSchema.omit({ now: true });
export const adminPromotionGetSchema = getPromotionCampaignSchema;
export const adminPromotionListSchema = z.strictObject({ page: promotionCampaignPageSchema.optional() });
export const adminPromotionPreviewSchema = adminPromotionCreateSchema;
export const adminPromotionRewardsListSchema = z.strictObject({
  targetUserId: idField().optional(),
  campaignId: idField().optional(),
  page: promotionCampaignPageSchema.optional(),
});
export const adminPromotionRewardRetrySchema = z.strictObject({ rewardId: idField() });
export const adminPromotionCodeBatchCreateSchema = createPromotionCodeBatchSchema.safeExtend({ now: z.never().optional() });
export const adminPromotionCodeBatchGetSchema = getPromotionCodeBatchSchema;
export const adminPromotionCodeGetSchema = getPromotionCodeSchema;
const codeBatchTermsShape = {
  ...adminPromotionCodeBatchCreateSchema.shape,
  requestKey: z.never().optional(),
  now: z.never().optional(),
};
// A form has no command key until persistence. The validation-only key delegates cross-field checks
// to the canonical command schema and is never returned or dispatched.
export const adminPromotionCodeBatchTermsSchema = z.strictObject(codeBatchTermsShape).superRefine((input, context) => {
  const parsed = adminPromotionCodeBatchCreateSchema.safeParse({ ...input, requestKey: "terms-validation" });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      context.addIssue({ code: "custom", path: issue.path, message: issue.message });
    }
  }
});
export const adminPromotionCodeBatchListSchema = z.strictObject({
  campaignId: listPromotionCodeBatchesSchema.shape.campaignId,
  page: promotionCampaignPageSchema.optional(),
  requestKey: createPromotionCodeBatchSchema.shape.requestKey.optional(),
}).refine((input) => input.requestKey === undefined || input.page?.cursor === undefined, validationKey("invalidObject"));
export const adminPromotionCodeListSchema = listPromotionCodesSchema;

const resourceIdentifier = trimmedString({ min: 1, max: DISCOUNT_RESOURCE_LIMITS.identifierLength });
const positiveInteger = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const resourceTimestamp = promotionTimestampSchema.min(1).nullable();
const couponSchema = z.strictObject({
  kind: z.literal("coupon"),
  discount: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("percent"), basisPoints: positiveInteger.max(10000) }),
    z.strictObject({ kind: z.literal("amount"), amountMinor: positiveInteger, currency: trimmedString({ min: 3, max: 3 }) }),
  ]),
  duration: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("once") }),
    z.strictObject({ kind: z.literal("forever") }),
    z.strictObject({ kind: z.literal("repeating"), months: positiveInteger }),
  ]),
  productIds: z.array(resourceIdentifier).max(DISCOUNT_RESOURCE_LIMITS.products),
  maxRedemptions: positiveInteger.nullable(),
  redeemBy: resourceTimestamp,
});
const promotionCodeSchema = z.strictObject({
  kind: z.literal("promotion_code"),
  couponResourceId: resourceIdentifier,
  code: trimmedString({ min: 1, max: DISCOUNT_RESOURCE_LIMITS.codeLength }),
  customerId: resourceIdentifier.nullable(),
  expiresAt: resourceTimestamp,
  maxRedemptions: positiveInteger.nullable(),
  firstTimeTransaction: z.boolean(),
  minimumAmountMinor: positiveInteger.nullable(),
  minimumAmountCurrency: trimmedString({ min: 3, max: 3 }).nullable(),
});
export const adminPromotionResourceTermsSchema = z.discriminatedUnion("kind", [couponSchema, promotionCodeSchema])
  .refine((terms) => normalizeDiscountResourceTerms(terms) !== null, validationKey("invalidObject")) satisfies z.ZodType<DiscountResourceTerms>;
export const adminPromotionResourceScopeSchema = z.strictObject({
  provider: z.literal("stripe"), accountId: resourceIdentifier, mode: z.enum(["test", "live"]),
});
export const adminPromotionResourcePrepareSchema = z.strictObject({
  scope: adminPromotionResourceScopeSchema,
  revisionId: trimmedString({ min: 1, max: DISCOUNT_RESOURCE_LIMITS.revisionIdLength }),
  requestKey: trimmedString({ min: 1, max: DISCOUNT_RESOURCE_LIMITS.requestKeyLength }),
  terms: adminPromotionResourceTermsSchema,
});
export const adminPromotionResourceImportSchema = adminPromotionResourcePrepareSchema.extend({ providerObjectId: resourceIdentifier });
export const adminPromotionResourceFormSchema = adminPromotionResourcePrepareSchema.omit({ revisionId: true }).extend({
  campaignId: idField(), campaignRevision: promotionVersionSchema, ruleKey: idField(),
});
export const adminPromotionResourceOperationSchema = z.strictObject({ operationId: idField() });
export const adminPromotionResourceListSchema = z.strictObject({
  scope: adminPromotionResourceScopeSchema.optional(),
  status: z.enum(["prepared", "writing", "unknown", "ready", "disabled", "needs_attention"]).optional(),
  page: promotionCampaignPageSchema.optional(),
});
export const adminPromotionResourceContextSchema = z.strictObject({
  couponCursor: promotionCampaignPageSchema.shape.cursor,
  couponLimit: promotionCampaignPageSchema.shape.limit,
});

export type AdminPromotionTerms = z.output<typeof adminPromotionTermsSchema>;
export type AdminPromotionResourceInput = z.output<typeof adminPromotionResourcePrepareSchema>;
export type AdminPromotionCodeBatchInput = z.output<typeof adminPromotionCodeBatchCreateSchema>;
export type AdminPromotionResourceFormInput = z.output<typeof adminPromotionResourceFormSchema>;
