/** @aiPurpose Trusted durable reward delivery and customer-safe source asset projections. */
import type { GrantFromSourceInput, GrantResult, RevokeFromSourceInput, RevokeFromSourceResult, ReverseFromSourceInput, ReverseFromSourceResult } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import type { PromotionActor, PromotionPage, PromotionPageInput, PromotionReward } from "../contracts";

/** @aiPurpose Observe the original promise and its actual asset state. @aiUsage Delivery status and displayState have different meanings; expiresAt is the reward window and assetExpiresAt comes from Billing. */
export interface PromotionRewardSummary {
  rewardId: string;
  campaignId: string;
  campaignRevision: number;
  ruleKey: string;
  occurrence: number;
  packageRef: PromotionReward["packageRef"];
  quantity: number;
  startsAt: number;
  expiresAt: number | null;
  assetExpiresAt: number | null;
  status: PromotionReward["status"];
  displayState: "pending" | "credited" | "partially_reversed" | "reversed" | "expired" | "blocked" | "canceled";
  fulfillmentIds: string[];
}

/** @aiPurpose Supply trusted Billing effects for a stored Reward. @aiUsage The production adapter uses truthful promotion/system sources and existing ledger recovery. */
export interface PromotionRewardBilling {
  grant(input: GrantFromSourceInput): Promise<GrantResult>;
  hold(input: RevokeFromSourceInput): Promise<GrantResult>;
  revoke(input: RevokeFromSourceInput): Promise<RevokeFromSourceResult>;
  reverse(input: ReverseFromSourceInput): Promise<ReverseFromSourceResult>;
}

/** @aiPurpose Apply Commerce's absolute refund quantity to the immutable reward source. @aiUsage Commerce owns money conversion; missing or incomplete issuance is held for review. */
export interface PromotionRewardReversal {
  rewardId: string;
  originalQuantity: number;
  cumulativeRevokeQuantity: number;
  evidenceId: string;
  requestKey: string;
}

export interface PromotionRewardReversalResult {
  status: "succeeded" | "review";
  reward: PromotionRewardSummary | null;
  reversal?: ReverseFromSourceResult;
}

/** @aiPurpose Deliver persisted decisions and read only their original beneficiary assets. @aiUsage list/fulfill/retry/cancel/recover are trusted internal/admin operations; live auth adapters supply actor for customer reads. */
export interface PromotionRewardsService {
  getMine(input: { actor: PromotionActor; rewardId: string }): Promise<PromotionRewardSummary | null>;
  listMine(input: { actor: PromotionActor; page?: PromotionPageInput }): Promise<PromotionPage<PromotionRewardSummary>>;
  list(input: { targetUserId?: string; campaignId?: string; page?: PromotionPageInput }): Promise<PromotionPage<PromotionRewardSummary>>;
  fulfill(input: { rewardId: string }): Promise<PromotionRewardSummary | null>;
  retry(input: { rewardId: string }): Promise<PromotionRewardSummary | null>;
  hold(input: { rewardId: string }): Promise<PromotionRewardSummary | null>;
  reverse(input: PromotionRewardReversal): Promise<PromotionRewardReversalResult>;
  cancel(input: { rewardId: string }): Promise<{ reward: PromotionRewardSummary | null; requiresReview: boolean }>;
  recover(input?: { limit?: number }): Promise<{ examined: number; succeeded: number; pending: number; blocked: number; canceled: number }>;
}
