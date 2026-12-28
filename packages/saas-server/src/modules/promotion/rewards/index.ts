/** @aiPurpose Expose native rewards capabilities and explicit adapters. */
export { createPromotionRewardsService } from "./service";
export type { PromotionRewardsService, PromotionRewardBilling } from "./contracts";
export type { PromotionRewardsDependencies, PromotionRewardAssets, StoredPromotionReward } from "./ports";
export type { PromotionRewardsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
