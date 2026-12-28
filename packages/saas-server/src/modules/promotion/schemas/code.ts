/** @aiPurpose Canonical bounded redemption-code commands shared by services, forms and machine adapters. */
import { minMaxString, trimmedString, validationKey, z } from "@xsaas/saas-server/contracts/validation.ts";
import type { CreatePromotionCodeBatchInput } from "@xsaas/saas-server/modules/promotion/codes/contracts.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { promotionCampaignPageSchema, promotionTimestampSchema } from "./campaign";

/** @aiPurpose Bound one atomic generation operation. @aiUsage Share with the batch count form control. */
export const MAX_PROMOTION_CODE_BATCH_SIZE = 100;
/** @aiPurpose Bound the operator-authored batch label. @aiUsage Share with label inputs and their canonical schema. */
export const MAX_PROMOTION_CODE_LABEL_LENGTH = 200;
/** @aiPurpose Bound raw redemption code entry. @aiUsage Share with customer code inputs; case remains significant. */
export const MAX_PROMOTION_CODE_LENGTH = 128;
const MAX_REQUEST_KEY_LENGTH = 128;

const positiveInteger = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const trustedClock = { now: promotionTimestampSchema.optional() };

/** @aiPurpose Validate immutable per-code terms and the batch aggregate cap. @aiUsage Adapters omit now from browser input; timestamps use UTC milliseconds with exclusive endsAt. */
export const createPromotionCodeBatchSchema = z.strictObject({
  requestKey: minMaxString({ min: 1, max: MAX_REQUEST_KEY_LENGTH }),
  campaignId: idField(),
  ruleKey: idField(),
  label: trimmedString({ min: 1, max: MAX_PROMOTION_CODE_LABEL_LENGTH }),
  count: positiveInteger.max(MAX_PROMOTION_CODE_BATCH_SIZE),
  batchMaximumClaims: positiveInteger,
  maximumClaims: positiveInteger,
  maximumUserClaims: positiveInteger,
  startsAt: promotionTimestampSchema,
  endsAt: promotionTimestampSchema,
  ...trustedClock,
}).superRefine((value, context) => {
  if (value.startsAt >= value.endsAt) {
    context.addIssue({ code: "custom", path: ["endsAt"], message: validationKey("invalidDate") });
  }
  if (value.maximumUserClaims > value.maximumClaims) {
    context.addIssue({ code: "custom", path: ["maximumUserClaims"], message: validationKey("invalidNumber") });
  }
}) satisfies z.ZodType<CreatePromotionCodeBatchInput>;

/** @aiPurpose Validate trusted native issuance separately from its canonical request body. @aiUsage Only authorized adapters supply actorUserId; never expose this envelope as browser/API input. */
export const createPromotionCodeBatchRequestSchema = z.strictObject({ actorUserId: idField(), command: createPromotionCodeBatchSchema });

/** @aiPurpose Validate one batch identity. @aiUsage Staff-only query; authorization belongs to its adapter. */
export const getPromotionCodeBatchSchema = z.strictObject({ batchId: idField() });
/** @aiPurpose Validate one code identity. @aiUsage Staff-only query returns the recoverable plaintext code. */
export const getPromotionCodeSchema = z.strictObject({ codeId: idField() });
/** @aiPurpose Validate idempotent batch disabling. @aiUsage Omit now from browser commands; repeated disabling keeps the first timestamp. */
export const disablePromotionCodeBatchSchema = getPromotionCodeBatchSchema.extend(trustedClock);
/** @aiPurpose Validate idempotent individual code disabling. @aiUsage Historical claims and code records remain readable. */
export const disablePromotionCodeSchema = getPromotionCodeSchema.extend(trustedClock);

/** @aiPurpose Validate bounded batch listings. @aiUsage page.cursor is an opaque continuation; keep campaignId unchanged while paging. */
export const listPromotionCodeBatchesSchema = z.strictObject({
  campaignId: idField().optional(), page: promotionCampaignPageSchema.optional(),
  issuance: z.strictObject({ actorUserId: idField(), requestKey: createPromotionCodeBatchSchema.shape.requestKey }).optional(),
}).refine((input) => !input.issuance || input.page?.cursor === undefined, validationKey("invalidObject"));
/** @aiPurpose Validate bounded code listings and export pages. @aiUsage Feed the returned cursor back with the same campaignId/batchId filters. */
export const listPromotionCodesSchema = z.strictObject({
  campaignId: listPromotionCodeBatchesSchema.shape.campaignId,
  page: listPromotionCodeBatchesSchema.shape.page,
  batchId: idField().optional(),
});

/** @aiPurpose Validate code entry while preserving secret case. @aiUsage Actor and beneficiary are resolved by trusted adapters and never accepted here. */
export const previewPromotionCodeSchema = z.strictObject({
  code: minMaxString({ min: 1, max: MAX_PROMOTION_CODE_LENGTH }).trim().min(1, validationKey("invalidString")),
  ...trustedClock,
});
/** @aiPurpose Validate a stable redemption attempt identity. @aiUsage Keep the original requestKey after uncertain outcomes; changing it consumes a separate allowance if admitted. */
export const redeemPromotionCodeSchema = previewPromotionCodeSchema.extend({ requestKey: minMaxString({ min: 1, max: MAX_REQUEST_KEY_LENGTH }) });

/** @aiPurpose Parsed batch creation command. @aiUsage Use the canonical schema for browser/API validation and omit the trusted clock field. */
export type CreatePromotionCodeBatchCommand = z.output<typeof createPromotionCodeBatchSchema>;
/** @aiPurpose Parsed redemption attempt. @aiUsage Combine with server-resolved actor facts only after authentication. */
export type RedeemPromotionCodeCommand = z.output<typeof redeemPromotionCodeSchema>;
