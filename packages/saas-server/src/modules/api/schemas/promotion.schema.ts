/** @aiPurpose Describe Promotion transport values while retaining canonical bounded campaign fields. */
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { promotionCampaignPageSchema, promotionCampaignTermsSchema, promotionConditionsSchema, promotionRuleSchema } from "@xsaas/saas-server/modules/promotion/schemas/campaign.ts";
import { integerQueryField, isoDateSchema } from "./common.schema.ts";
import { definitionRefSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { promotionCustomerOverviewSchema, promotionCustomerPageSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-customer.ts";
import { PROMOTION_PAGE_MAX_SIZE } from "@xsaas/saas-server/modules/promotion/queries/pagination.ts";
import { CUSTOMER_ONBOARDING_REJECTION_CODES } from "@xsaas/saas-server/modules/promotion/customer/contracts.ts";

const DEFAULT_PAGE_SIZE = 25;

export const promotionPageQuerySchema = promotionCampaignPageSchema.extend({
  limit: integerQueryField({ min: 1, max: PROMOTION_PAGE_MAX_SIZE, fallback: DEFAULT_PAGE_SIZE }),
});
export const promotionCustomerPageQuerySchema = promotionCustomerPageSchema.extend({
  limit: promotionPageQuerySchema.shape.limit,
});
export const promotionOverviewQuerySchema = promotionCustomerOverviewSchema;

const conditionsResponseSchema = z.object({
  ...promotionConditionsSchema.shape,
  registeredAfter: isoDateSchema.optional(),
  registeredBefore: isoDateSchema.optional(),
});
const ruleResponseSchema = z.object({ ...promotionRuleSchema.shape, conditions: conditionsResponseSchema });
export const promotionTermsResponseSchema = z.object({
  ...promotionCampaignTermsSchema.shape,
  startsAt: isoDateSchema,
  endsAt: isoDateSchema,
  rules: z.array(ruleResponseSchema),
});
export const promotionCampaignResponseSchema = z.object({
  campaignId: idField(),
  state: z.enum(["draft", "active", "paused", "ended"]),
  draft: promotionTermsResponseSchema,
  draftVersion: z.number().int(),
  activeRevision: z.number().int().nullable(),
  createdAt: isoDateSchema,
  updatedAt: isoDateSchema,
});
export const promotionRevisionResponseSchema = promotionTermsResponseSchema.extend({
  campaignId: idField(), revision: z.number().int(), publishedAt: isoDateSchema,
});
export const promotionFailureResponseSchema = z.object({
  code: z.string(), retryAt: isoDateSchema.optional(),
});

/** @aiPurpose Preserve typed native refusals without converting them into fake successful changes. @aiUsage Use for native PromotionResult command responses. */
export function promotionResultSchema<Value extends z.ZodType>(value: Value) {
  return z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), value }),
    z.object({ ok: z.literal(false), error: promotionFailureResponseSchema }),
  ]);
}

export const promotionCampaignResultSchema = promotionResultSchema(promotionCampaignResponseSchema);
export const promotionRevisionResultSchema = promotionResultSchema(promotionRevisionResponseSchema);
export const promotionCampaignPageResponseSchema = z.object({
  items: z.array(promotionCampaignResponseSchema), nextCursor: z.string().nullable(),
});

export const promotionRewardPromiseResponseSchema = z.object({
  rewardId: idField(), campaignId: idField(), campaignRevision: z.number().int(), ruleKey: idField(),
  packageRef: definitionRefSchema, quantity: z.number().int(), startsAt: isoDateSchema, expiresAt: isoDateSchema.nullable(),
  status: z.enum(["pending", "processing", "succeeded", "blocked", "canceled"]),
});
export const promotionRewardResponseSchema = promotionRewardPromiseResponseSchema.extend({
  occurrence: z.number().int(), assetExpiresAt: isoDateSchema.nullable(),
  displayState: z.enum(["pending", "credited", "partially_reversed", "reversed", "expired", "blocked", "canceled"]),
  fulfillmentIds: z.array(idField()),
});
export const promotionRewardPageResponseSchema = z.object({
  items: z.array(promotionRewardResponseSchema), nextCursor: z.string().nullable(),
});
export const promotionReferralResponseSchema = z.object({
  displayName: z.string(), registeredAt: isoDateSchema, verifiedAt: isoDateSchema.nullable(),
});
export const promotionReferralPageResponseSchema = z.object({
  items: z.array(promotionReferralResponseSchema), nextCursor: z.string().nullable(),
});
const promotionCheckInResponseSchema = z.object({
  campaignId: idField(), ruleKey: idField(), eligible: z.boolean(),
  nextEligibleAt: isoDateSchema.nullable(), lastClaimAt: isoDateSchema.nullable(),
  failure: promotionFailureResponseSchema.optional(),
});
export const promotionCheckInResultSchema = promotionResultSchema(promotionCheckInResponseSchema);
const promotionReceiptResponseSchema = z.object({
  replayed: z.boolean(), rewards: z.array(promotionRewardPromiseResponseSchema),
});
export const promotionReceiptResultSchema = promotionResultSchema(promotionReceiptResponseSchema);
export const promotionOverviewResponseSchema = z.object({
  referral: promotionResultSchema(z.object({ code: z.string(), codeActive: z.boolean(), registered: z.number().int(), verified: z.number().int() })),
  referrals: promotionReferralPageResponseSchema,
  onboarding: z.array(z.object({
    campaignId: idField(), campaignRevision: z.number().int(), ruleKey: idField(), startsAt: isoDateSchema,
    planned: z.number().int(), succeeded: z.number().int(), pending: z.number().int(), blocked: z.number().int(), canceled: z.number().int(),
    admission: z.enum(["pending", "accepted", "rejected"]),
    rejectionCode: z.enum(CUSTOMER_ONBOARDING_REJECTION_CODES).optional()
      .describe("Safe reason for the last refused newcomer admission. Omitted for accepted/pending or private/unknown reasons; does not classify retryability."),
    nextStartsAt: isoDateSchema.nullable(), endsAt: isoDateSchema.nullable(),
  })),
  checkIns: z.object({ items: z.array(z.object({ name: z.string(), campaignId: idField(), ruleKey: idField(), status: promotionCheckInResultSchema })), nextCursor: z.string().nullable() }),
  rewards: promotionRewardPageResponseSchema,
});
