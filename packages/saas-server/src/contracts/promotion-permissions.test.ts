/** @aiPurpose Pin each Promotion operation to its intended read/write scope and separate machine surface. */
import { expect, test } from "vitest";
import { ADMIN_API_BASE_PATH, API_V1_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { adminPromotionContract } from "./admin/promotion";
import { promotionContract } from "./public/promotion";

const customerScopes = {
  getMyPromotionOverview: "promotion:read",
  listMyPromotionRewards: "promotion:read",
  listMyPromotionReferrals: "promotion:read",
  getMyPromotionCheckIn: "promotion:read",
  claimMyPromotionCheckIn: "promotion:write",
  redeemMyPromotionCode: "promotion:write",
} as const satisfies Record<keyof typeof promotionContract, string>;

const staffScopes = {
  adminGetPromotionResourceContext: "admin:read",
  adminCreatePromotionCodeBatch: "admin:write",
  adminListPromotionCodeBatches: "admin:read",
  adminGetPromotionCodeBatch: "admin:read",
  adminDisablePromotionCodeBatch: "admin:write",
  adminListPromotionCodes: "admin:read",
  adminGetPromotionCode: "admin:read",
  adminDisablePromotionCode: "admin:write",
  adminPreviewPromotionCampaign: "admin:read",
  adminListPromotionCampaigns: "admin:read",
  adminGetPromotionCampaign: "admin:read",
  adminCreatePromotionCampaign: "admin:write",
  adminUpdatePromotionCampaign: "admin:write",
  adminPublishPromotionCampaign: "admin:write",
  adminSetPromotionCampaignState: "admin:write",
  adminListPromotionRewards: "admin:read",
  adminRetryPromotionReward: "admin:write",
  adminListPromotionResources: "admin:read",
  adminGetPromotionResource: "admin:read",
  adminPreparePromotionResource: "admin:write",
  adminCreatePromotionResource: "admin:write",
  adminImportPromotionResource: "admin:write",
  adminDisablePromotionResource: "admin:write",
  adminSyncPromotionResource: "admin:write",
  adminRecoverPromotionResource: "admin:write",
} as const satisfies Record<keyof typeof adminPromotionContract, string>;

test.each(Object.entries(customerScopes))("PB-PERM-01 public %s requires %s and account audience", (operationId, scope) => {
  const operation = Object.values(promotionContract).find((entry) => entry["~orpc"].route.operationId === operationId);
  expect(operation?.["~orpc"].meta).toMatchObject({ scope, audience: "account" });
  expect(operation?.["~orpc"].route.path).toMatch(new RegExp(`^${API_V1_BASE_PATH}/promotions(?:/|$)`));
});

test.each(Object.entries(staffScopes))("PB-PERM-01 staff %s requires %s on the internal surface", (operationId, scope) => {
  const operation = Object.values(adminPromotionContract).find((entry) => entry["~orpc"].route.operationId === operationId);
  expect(operation?.["~orpc"].meta.scope).toBe(scope);
  expect(operation?.["~orpc"].route.path).toMatch(new RegExp(`^${ADMIN_API_BASE_PATH}/promotions(?:/|$)`));
});

test("PB-PERM-01 every Promotion operation has a permission expectation", () => {
  expect(Object.keys(promotionContract).sort()).toEqual(Object.keys(customerScopes).sort());
  expect(Object.keys(adminPromotionContract).sort()).toEqual(Object.keys(staffScopes).sort());
});
