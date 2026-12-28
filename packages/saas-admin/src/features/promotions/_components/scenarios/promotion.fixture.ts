/** @aiPurpose Describe synthetic immutable campaigns, resource commands, rewards and redemption receipts using native contracts. */
import type { PromotionCampaign } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { DiscountResource, DiscountResourcesContext } from "@xsaas/saas-server/modules/promotion/discounts/resources/contracts.ts";
import type { PromotionRewardSummary } from "@xsaas/saas-server/modules/promotion/rewards/contracts.ts";
import type { PromotionCodeBatchReceipt } from "@xsaas/saas-server/modules/promotion/codes/contracts.ts";
import type { AdminPromotionCodeBatchInput } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";
import { checkoutDiscountRevisionId } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";

const now = Date.UTC(2026, 9, 15, 12);
export const campaign: PromotionCampaign = {
  campaignId: "campaign-preview", state: "draft", draftVersion: 2, activeRevision: null, createdAt: now - 86400000, updatedAt: now,
  draft: { name: "First payment recognition", startsAt: now, endsAt: now + 2592000000, limits: { campaignClaims: 100, userClaims: 3, userPeriodClaims: 1, budgetUnits: 10000 }, rules: [{ key: "first-payments", kind: "referral_payment", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: false, referralPayment: { firstPayments: 3, waitingSeconds: 604800, paymentWindowSeconds: 7776000, combinesWithDiscount: false, productRefs: [{ id: "product-preview", revision: 2 }], reward: { kind: "amount_ratio", packageRef: { id: "package-preview", revision: 3 }, currency: "usd", quantityNumerator: 1, minorDenominator: 10, maximumQuantity: 1000, budgetUnitsPerQuantity: 1, validitySeconds: 172800 } } }] },
};
export const resource: DiscountResource = {
  operationId: "discount-operation-preview", accountId: "acct_preview", mode: "test", requestKey: "discount-original-key", revisionId: checkoutDiscountRevisionId({ campaignId: campaign.campaignId, revision: 1, ruleKey: "discount" }), kind: "coupon", couponResourceId: null,
  specification: { source: "create", importObjectId: null, couponId: null, terms: { kind: "coupon", discount: { kind: "percent", basisPoints: 3000 }, duration: { kind: "once" }, productIds: ["prod_preview"], maxRedemptions: 100, redeemBy: now + 86400000 } },
  providerIdempotencyKey: "provider-original-key", providerObjectId: null, desiredState: "enabled", status: "unknown", providerSnapshot: null, lastError: "recovery_incomplete", leaseToken: null, leaseUntil: null, createdAt: now - 60000, updatedAt: now, verifiedAt: null, firstAttemptAt: now - 60000, version: 2,
};
export const resourceContext: DiscountResourcesContext = { scope: { provider: "stripe", accountId: resource.accountId, mode: resource.mode }, products: [{ label: "Processing pack", productId: "prod_preview", priceId: "price_preview", productRef: { id: "product-preview", revision: 2 }, currency: "usd", amountMinor: 2500, interval: null, source: "binding" }], productsComplete: true, coupons: { items: [], nextCursor: null }, warnings: [] };
export const reward: PromotionRewardSummary = { rewardId: "reward-original-preview", campaignId: campaign.campaignId, campaignRevision: 1, ruleKey: "first-payments", occurrence: 1, packageRef: { id: "package-preview", revision: 3 }, quantity: 100, startsAt: now - 60000, expiresAt: now + 172800000, assetExpiresAt: null, status: "blocked", displayState: "blocked", fulfillmentIds: ["fulfillment-original-preview"] };
export const issuance: AdminPromotionCodeBatchInput = { requestKey: "issuance-original-key", campaignId: campaign.campaignId, ruleKey: "gift-code", label: "Support allowance", count: 1, batchMaximumClaims: 1, maximumClaims: 1, maximumUserClaims: 1, startsAt: now, endsAt: now + 86400000 };
export const receipt: PromotionCodeBatchReceipt = { batch: { batchId: "batch-original-preview", campaignId: issuance.campaignId, ruleKey: issuance.ruleKey, label: issuance.label, count: 1, maximumClaims: 1, disabledAt: now, createdAt: now }, codes: [{ codeId: "code-original-preview", batchId: "batch-original-preview", campaignId: issuance.campaignId, ruleKey: issuance.ruleKey, code: "PreviewCaseSensitive", maximumClaims: 1, maximumUserClaims: 1, startsAt: issuance.startsAt, endsAt: issuance.endsAt, disabledAt: null, createdAt: now }] };
