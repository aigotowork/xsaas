/** @aiPurpose Describe staff resource and reward projections without exposing provider leases or secrets. */
import { validationKey, z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { adminPromotionResourceContextSchema, adminPromotionResourceListSchema, adminPromotionResourceScopeSchema, adminPromotionResourceTermsSchema, adminPromotionRewardsListSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";
import { isoDateSchema } from "./common.schema.ts";
import { promotionPageQuerySchema, promotionResultSchema, promotionTermsResponseSchema } from "./promotion.schema.ts";
import { MAX_PROMOTION_CODE_BATCH_SIZE, createPromotionCodeBatchSchema, listPromotionCodeBatchesSchema, listPromotionCodesSchema } from "@xsaas/saas-server/modules/promotion/schemas/code.ts";
import { definitionRefSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";

export const adminPromotionResourceContextQuerySchema = adminPromotionResourceContextSchema.extend({
  couponLimit: promotionPageQuerySchema.shape.limit,
});

export const adminPromotionPreviewResultSchema = promotionResultSchema(z.object({ terms: promotionTermsResponseSchema }));
export const adminPromotionRewardQuerySchema = promotionPageQuerySchema.extend({
  targetUserId: adminPromotionRewardsListSchema.shape.targetUserId,
  campaignId: adminPromotionRewardsListSchema.shape.campaignId,
});
export const adminPromotionResourceQuerySchema = promotionPageQuerySchema.extend({
  accountId: adminPromotionResourceScopeSchema.shape.accountId.optional(),
  mode: adminPromotionResourceScopeSchema.shape.mode.optional(),
  status: adminPromotionResourceListSchema.shape.status,
}).refine((query) => (query.accountId === undefined) === (query.mode === undefined), validationKey("invalidObject"));

const [coupon, code] = adminPromotionResourceTermsSchema.options;
const adminPromotionResourceTermsResponseSchema = z.discriminatedUnion("kind", [
  z.object({ ...coupon.shape, redeemBy: isoDateSchema.nullable() }),
  z.object({ ...code.shape, expiresAt: isoDateSchema.nullable() }),
]);
export const adminPromotionResourceContextResponseSchema = z.object({
  scope: adminPromotionResourceScopeSchema,
  products: z.array(z.object({
    label: z.string(), productId: z.string(), priceId: z.string(), productRef: definitionRefSchema,
    currency: z.string(), amountMinor: z.number().int(), interval: z.enum(["month", "year"]).nullable(), source: z.enum(["binding", "legacy"]),
  })),
  productsComplete: z.boolean(),
  coupons: z.object({
    items: z.array(z.object({
      operationId: idField(), providerObjectId: z.string(), revisionId: z.string(), label: z.string(),
      terms: adminPromotionResourceTermsResponseSchema.options[0],
    })),
    nextCursor: z.string().nullable(),
  }),
  warnings: z.array(z.object({ code: z.enum(["product_limit", "product_unmapped", "product_unavailable", "product_mismatch"]), priceId: z.string().optional() })),
});
export const adminPromotionResourceResponseSchema = z.object({
  operationId: idField(), accountId: z.string(), mode: z.enum(["test", "live"]),
  requestKey: z.string(), revisionId: z.string(), kind: z.enum(["coupon", "promotion_code"]),
  couponResourceId: idField().nullable(), providerObjectId: z.string().nullable(),
  source: z.enum(["create", "import"]), terms: adminPromotionResourceTermsResponseSchema,
  desiredState: z.enum(["enabled", "disabled"]), status: z.enum(["prepared", "writing", "unknown", "ready", "disabled", "needs_attention"]),
  providerState: z.object({ active: z.boolean(), timesRedeemed: z.number().int() }).nullable(),
  lastError: z.string().nullable(), createdAt: isoDateSchema, updatedAt: isoDateSchema,
  verifiedAt: isoDateSchema.nullable(), firstAttemptAt: isoDateSchema.nullable(), version: z.number().int(),
});
export const adminPromotionResourceResultSchema = promotionResultSchema(adminPromotionResourceResponseSchema);
export const adminPromotionResourcePageResponseSchema = z.object({
  items: z.array(adminPromotionResourceResponseSchema), nextCursor: z.string().nullable(),
});

export const adminPromotionCodeBatchQuerySchema = promotionPageQuerySchema.extend({
  campaignId: listPromotionCodeBatchesSchema.shape.campaignId,
  requestKey: createPromotionCodeBatchSchema.shape.requestKey.optional(),
}).strict().refine((query) => query.requestKey === undefined || query.cursor === undefined, validationKey("invalidObject"));
export const adminPromotionCodeQuerySchema = promotionPageQuerySchema.extend({
  campaignId: listPromotionCodesSchema.shape.campaignId,
  batchId: listPromotionCodesSchema.shape.batchId,
}).strict();
export const adminPromotionCodeBatchResponseSchema = z.object({
  batchId: idField(), campaignId: idField(), ruleKey: idField(), label: z.string(), count: z.number().int(),
  maximumClaims: z.number().int(), disabledAt: isoDateSchema.nullable(), createdAt: isoDateSchema,
});
export const adminPromotionCodeResponseSchema = z.object({
  codeId: idField(), batchId: idField(), campaignId: idField(), ruleKey: idField(), code: z.string(),
  maximumClaims: z.number().int(), maximumUserClaims: z.number().int(),
  startsAt: isoDateSchema, endsAt: isoDateSchema, disabledAt: isoDateSchema.nullable(), createdAt: isoDateSchema,
});
const adminPromotionCodeBatchReceiptSchema = z.object({ batch: adminPromotionCodeBatchResponseSchema, codes: z.array(adminPromotionCodeResponseSchema).max(MAX_PROMOTION_CODE_BATCH_SIZE) });
export const adminPromotionCodeBatchResultSchema = promotionResultSchema(adminPromotionCodeBatchResponseSchema);
export const adminPromotionCodeResultSchema = promotionResultSchema(adminPromotionCodeResponseSchema);
export const adminPromotionCodeBatchCreateResultSchema = promotionResultSchema(adminPromotionCodeBatchReceiptSchema);
export const adminPromotionCodeBatchPageResponseSchema = z.object({ items: z.array(adminPromotionCodeBatchResponseSchema), nextCursor: z.string().nullable() });
export const adminPromotionCodePageResponseSchema = z.object({ items: z.array(adminPromotionCodeResponseSchema), nextCursor: z.string().nullable() });
