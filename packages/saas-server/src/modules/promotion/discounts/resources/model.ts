/** @aiPurpose Pure Coupon/PromotionCode values and immutable provider-resource receipts. */
import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";


/** @aiPurpose Immutable Coupon rules. @aiUsage Money is integer minor units; percent uses integer basis points; timestamps are milliseconds divisible by 1000. */
export interface CouponTerms {
  kind: "coupon";
  discount: { kind: "percent"; basisPoints: number } | { kind: "amount"; amountMinor: number; currency: string };
  duration: { kind: "once" | "forever" } | { kind: "repeating"; months: number };
  productIds: string[];
  maxRedemptions: number | null;
  redeemBy: number | null;
}
/** @aiPurpose PromotionCode restrictions distinct from the underlying Coupon. @aiUsage Null means unrestricted; currency must accompany a non-null minimum. */
export interface PromotionCodeRules {
  code: string;
  customerId: string | null;
  expiresAt: number | null;
  maxRedemptions: number | null;
  firstTimeTransaction: boolean;
  minimumAmountMinor: number | null;
  minimumAmountCurrency: string | null;
}
/** @aiPurpose Fixed local Coupon reference plus code-specific restrictions. @aiUsage A code-backed checkout must pass the PromotionCode ID to Stripe. */
export interface PromotionCodeTerms extends PromotionCodeRules { kind: "promotion_code"; couponResourceId: string }
export type DiscountResourceTerms = CouponTerms | PromotionCodeTerms;
export type DiscountResourceStatus = "prepared" | "writing" | "unknown" | "ready" | "disabled" | "needs_attention";
export type DiscountResourceFailureCode = "invalid_input" | "request_conflict" | "not_found" | "scope_mismatch" | "coupon_not_ready" | "rules_mismatch" | "provider_unavailable" | "provider_rejected" | "recovery_incomplete" | "provider_duplicate" | "resource_disabled" | "busy";
/** @aiPurpose Durable immutable creation/import command. @aiUsage Persist before any provider mutation and never rotate providerIdempotencyKey. */
/** @aiPurpose Durable resource and operation receipt. @aiUsage Only ready plus enabled and fresh exact verification admits new discounts; unknown is never failure proof. */
export interface DiscountResourceSpecification {
  terms: DiscountResourceTerms;
  source: "create" | "import";
  importObjectId: string | null;
  couponId: string | null;
}
/** @aiPurpose Verified provider projection. @aiUsage Unsupported remote rules fail closed; ownership metadata is required only for newly created objects. */
export interface DiscountResourceSnapshot {
  scope: ProviderScope;
  objectId: string;
  terms: CouponTerms | (PromotionCodeRules & { kind: "promotion_code"; couponId: string });
  active: boolean;
  timesRedeemed: number;
  operationId: string | null;
  revisionId: string | null;
}
export interface DiscountResource {
  operationId: string;
  accountId: string;
  mode: ProviderScope["mode"];
  requestKey: string;
  revisionId: string;
  kind: DiscountResourceTerms["kind"];
  couponResourceId: string | null;
  specification: DiscountResourceSpecification;
  providerIdempotencyKey: string;
  providerObjectId: string | null;
  desiredState: "enabled" | "disabled";
  status: DiscountResourceStatus;
  providerSnapshot: DiscountResourceSnapshot | null;
  lastError: DiscountResourceFailureCode | null;
  leaseToken: string | null;
  leaseUntil: number | null;
  createdAt: number;
  updatedAt: number;
  verifiedAt: number | null;
  firstAttemptAt: number | null;
  version: number;
}
