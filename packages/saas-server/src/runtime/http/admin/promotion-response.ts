/** @aiPurpose Serialize staff Promotion projections while keeping provider execution leases private. */
import type { DiscountResource, DiscountResourceResult, DiscountResourcesContext } from "@xsaas/saas-server/modules/promotion/discounts/resources/contracts.ts";
import type { PromotionCode, PromotionCodeBatch } from "@xsaas/saas-server/modules/promotion/codes/contracts.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { adminPromotionCodeBatchResponseSchema, adminPromotionCodeResponseSchema, adminPromotionResourceContextResponseSchema, adminPromotionResourceResponseSchema, adminPromotionResourceResultSchema } from "@xsaas/saas-server/modules/api/schemas/promotion-admin.schema.ts";

/** @aiPurpose Serialize verified provider context and native bounded selectors. @aiUsage Only the staff facade may obtain this read-only context. */
export function adminPromotionResourceContextResponse(context: DiscountResourcesContext): z.output<typeof adminPromotionResourceContextResponseSchema> {
  return { scope: context.scope, products: context.products, productsComplete: context.productsComplete,
    coupons: { ...context.coupons, items: context.coupons.items.map((coupon) => ({ ...coupon, terms: { ...coupon.terms, redeemBy: nullableIso(coupon.terms.redeemBy) } })) },
    warnings: context.warnings };
}

/** @aiPurpose Preserve lifecycle refusals alongside safe original operation receipts. @aiUsage Staff resource mutation results. */
export function adminPromotionResourceResultResponse(result: DiscountResourceResult<DiscountResource>): z.output<typeof adminPromotionResourceResultSchema> {
  return result.ok ? { ok: true, value: adminPromotionResourceResponse(result.value) } : result;
}

/** @aiPurpose Return staff-visible immutable rules, reconciliation state and original operation identity. @aiUsage Never serialize the internal resource record directly into an API response. */
export function adminPromotionResourceResponse(resource: DiscountResource): z.output<typeof adminPromotionResourceResponseSchema> {
  const terms = resource.specification.terms;
  return {
    operationId: resource.operationId, accountId: resource.accountId, mode: resource.mode,
    requestKey: resource.requestKey, revisionId: resource.revisionId, kind: resource.kind,
    couponResourceId: resource.couponResourceId, providerObjectId: resource.providerObjectId,
    source: resource.specification.source,
    terms: terms.kind === "coupon" ? { ...terms, redeemBy: nullableIso(terms.redeemBy) } : { ...terms, expiresAt: nullableIso(terms.expiresAt) },
    desiredState: resource.desiredState, status: resource.status,
    providerState: resource.providerSnapshot ? { active: resource.providerSnapshot.active, timesRedeemed: resource.providerSnapshot.timesRedeemed } : null,
    lastError: resource.lastError, createdAt: new Date(resource.createdAt).toISOString(), updatedAt: new Date(resource.updatedAt).toISOString(),
    verifiedAt: nullableIso(resource.verifiedAt), firstAttemptAt: nullableIso(resource.firstAttemptAt), version: resource.version,
  };
}

/** @aiPurpose Serialize the original batch capacity and disable marker. @aiUsage Internal staff API only. */
export function adminPromotionCodeBatchResponse(batch: PromotionCodeBatch): z.output<typeof adminPromotionCodeBatchResponseSchema> {
  return { ...batch, disabledAt: nullableIso(batch.disabledAt), createdAt: new Date(batch.createdAt).toISOString() };
}

/** @aiPurpose Serialize recoverable entitlement codes without treating them as checkout codes. @aiUsage Only staff code management routes return plaintext codes. */
export function adminPromotionCodeResponse(code: PromotionCode): z.output<typeof adminPromotionCodeResponseSchema> {
  return { ...code, startsAt: new Date(code.startsAt).toISOString(), endsAt: new Date(code.endsAt).toISOString(), disabledAt: nullableIso(code.disabledAt), createdAt: new Date(code.createdAt).toISOString() };
}

function nullableIso(time: number | null): string | null {
  return time === null ? null : new Date(time).toISOString();
}
