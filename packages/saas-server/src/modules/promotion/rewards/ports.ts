/** @aiPurpose Preserve reward attempt fencing and source decisions behind explicit persistence and Billing ports. */
import type { PromotionRewardBilling } from "./contracts";
import type { PromotionRewardsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import type { RewardAsset } from "./projection";
export type { StoredPromotionReward, RewardListInput } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
export interface PromotionRewardAssets {
  read(input: { rewardIds: string[] }): Promise<(RewardAsset & { sourceId: string })[]>;
  recipientReady(input: { workspaceId: string; expectedUserId: string; now: number }): Promise<boolean>;
}
export interface PromotionRewardsDependencies {
  repo: PromotionRewardsRepo; billing: PromotionRewardBilling; assets: PromotionRewardAssets; now: () => number;
}
