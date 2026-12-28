import type { PromotionActor, PromotionPageInput, PromotionReward } from "@xsaas/saas-server/modules/promotion/contracts.ts";

export interface StoredPromotionReward {
  rewardId: string; claimId: string; campaignId: string; campaignRevision: number; ruleKey: string;
  sourceKind: PromotionReward["source"]["kind"]; sourceId: string; targetUserId: string; workspaceId: string;
  packageId: string; packageRevision: number; quantity: number; budgetUnits: number;
  startsAt: number; expiresAt: number | null; occurrence: number; status: PromotionReward["status"];
  fulfillmentIds: string[]; lastError: string | null; attemptCount: number; nextAttemptAt: number;
  createdAt: number; updatedAt: number; canceledAt: number | null;
}
export interface RewardListInput { targetUserId?: string; campaignId?: string; workspaceId?: string; page?: PromotionPageInput }
export interface PromotionRewardsRepo {
  read(input: { rewardId: string }): Promise<StoredPromotionReward | null>;
  readMine(input: { actor: PromotionActor; rewardId: string }): Promise<StoredPromotionReward | null>;
  list(input: RewardListInput): Promise<{ items: StoredPromotionReward[]; nextCursor: string | null }>;
  recipientUnavailable(input: { rewardId: string; now: number; retryAt: number }): Promise<void>;
  beginAttempt(input: { rewardId: string; now: number; retryAt: number }): Promise<{ attemptCount: number } | null>;
  finishAttempt(input: { rewardId: string; attemptCount: number; status: PromotionReward["status"]; fulfillmentIds?: string[]; lastError: string | null; now: number; retryAt: number }): Promise<void>;
  cancel(input: { rewardId: string; canceledAt: number; now: number; retryAt: number }): Promise<void>;
  recordRevocation(input: { rewardId: string; fulfillmentIds: string[]; requiresReview: boolean; now: number }): Promise<void>;
  hold(input: { rewardId: string; now: number; retryAt: number }): Promise<void>;
  recordHold(input: { rewardId: string; fulfillmentIds: string[]; now: number }): Promise<void>;
  listDue(input: { now: number; limit: number }): Promise<StoredPromotionReward[]>;
}
