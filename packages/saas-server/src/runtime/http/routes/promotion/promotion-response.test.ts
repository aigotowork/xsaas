/** @aiPurpose Pin customer privacy and original reward/Stripe recovery semantics at the API projection. */
import { expect, test } from "vitest";
import { promotionReceiptResultResponse, promotionRewardResponse } from "./promotion-response";
import { adminPromotionResourceContextResponse, adminPromotionResourceResponse } from "@xsaas/saas-server/runtime/http/admin/promotion-response.ts";
import type { CustomerPromotionReward } from "@xsaas/saas-server/modules/promotion/customer/contracts.ts";
import type { DiscountResource, DiscountResourcesContext } from "@xsaas/saas-server/modules/promotion/discounts/resources/contracts.ts";

import { promotionReceiptResultSchema, promotionRewardResponseSchema } from "@xsaas/saas-server/modules/api/schemas/promotion.schema.ts";
import { adminPromotionResourceContextQuerySchema, adminPromotionResourceContextResponseSchema, adminPromotionResourceResponseSchema } from "@xsaas/saas-server/modules/api/schemas/promotion-admin.schema.ts";

const reward: CustomerPromotionReward = {
  rewardId: "reward-1", campaignId: "campaign-1", campaignRevision: 2, ruleKey: "welcome",
  packageRef: { id: "package-1", revision: 3 }, quantity: 20, startsAt: 1_800_000_000_000,
  expiresAt: null, status: "succeeded", occurrence: 0, assetExpiresAt: 1_800_172_800_000,
  displayState: "partially_reversed", fulfillmentIds: ["fulfillment-1"],
};

test("observed asset expiry and partial reversal remain distinct from the promise window", () => {
  const nativeReward = { ...reward, sourceId: "private-payment", targetUserId: "another-user" };
  const response = promotionRewardResponse(nativeReward);
  expect(promotionRewardResponseSchema.parse(response)).toMatchObject({
    expiresAt: null, assetExpiresAt: new Date(1_800_172_800_000).toISOString(), displayState: "partially_reversed",
    fulfillmentIds: reward.fulfillmentIds,
  });
  expect(response).not.toHaveProperty("sourceId");
  expect(response).not.toHaveProperty("targetUserId");
});

test("admission receipt exposes promise facts without inventing delivery or leaking private sources", () => {
  const nativeReward = { ...reward, claimId: "private-claim", source: { kind: "payment", sourceId: "private-payment" } };
  const response = promotionReceiptResultResponse({ ok: true, value: { replayed: true, rewards: [nativeReward] } });
  expect(promotionReceiptResultSchema.parse(response)).toMatchObject({ ok: true, value: { replayed: true, rewards: [{ status: "succeeded" }] } });
  if (!response.ok) {
    throw new Error("Expected an accepted receipt");
  }
  expect(response.value.rewards[0]).not.toHaveProperty("claimId");
  expect(response.value.rewards[0]).not.toHaveProperty("source");
  expect(response.value.rewards[0]).not.toHaveProperty("displayState");
});

test("unknown Stripe operation preserves recovery identity while hiding execution keys and leases", () => {
  const resource: DiscountResource = {
    operationId: "operation-1", accountId: "account-1", mode: "test", requestKey: "request-1", revisionId: "revision-1",
    kind: "coupon", couponResourceId: null,
    specification: { source: "create", importObjectId: null, couponId: null, terms: {
      kind: "coupon", discount: { kind: "percent", basisPoints: 2000 }, duration: { kind: "once" },
      productIds: [], maxRedemptions: 100, redeemBy: null,
    } },
    providerIdempotencyKey: "private-provider-key", providerObjectId: null, desiredState: "enabled", status: "unknown",
    providerSnapshot: null, lastError: "provider_unavailable", leaseToken: "private-lease", leaseUntil: 1_800_000_060_000,
    createdAt: 1_800_000_000_000, updatedAt: 1_800_000_010_000, verifiedAt: null, firstAttemptAt: 1_800_000_000_000, version: 2,
  };
  const response = adminPromotionResourceResponse(resource);
  expect(adminPromotionResourceResponseSchema.parse(response)).toMatchObject({
    operationId: resource.operationId, requestKey: resource.requestKey, status: "unknown", lastError: "provider_unavailable", providerObjectId: null,
  });
  expect(response).not.toHaveProperty("providerIdempotencyKey");
  expect(response).not.toHaveProperty("leaseToken");
  expect(response).not.toHaveProperty("leaseUntil");
});

test("verified preparation context preserves bounded native choices and accepts no account override", () => {
  const context: DiscountResourcesContext = {
    scope: { provider: "stripe", accountId: "verified-account", mode: "test" }, products: [], productsComplete: false,
    coupons: { items: [{ operationId: "coupon-operation", providerObjectId: "coupon-1", revisionId: "revision-1", label: "30%",
      terms: { kind: "coupon", discount: { kind: "percent", basisPoints: 3000 }, duration: { kind: "once" }, productIds: [], maxRedemptions: null, redeemBy: 1_800_000_000_000 } }], nextCursor: "native-next" },
    warnings: [{ code: "product_unmapped", priceId: "price-1" }],
  };
  expect(adminPromotionResourceContextResponseSchema.parse(adminPromotionResourceContextResponse(context))).toMatchObject({
    scope: context.scope, productsComplete: false, warnings: context.warnings,
    coupons: { nextCursor: "native-next", items: [{ operationId: "coupon-operation", terms: { redeemBy: new Date(1_800_000_000_000).toISOString() } }] },
  });
  expect(adminPromotionResourceContextQuerySchema.safeParse({ accountId: "other-account", mode: "live" }).success).toBe(false);
  expect(adminPromotionResourceContextQuerySchema.parse({ couponLimit: "2", couponCursor: "native-next" })).toEqual({ couponLimit: 2, couponCursor: "native-next" });
});
