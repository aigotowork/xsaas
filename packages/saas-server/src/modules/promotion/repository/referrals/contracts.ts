import type { PromotionActor, PromotionFailure, PromotionPage } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { ReferralCode, ReferralListItem } from "@xsaas/saas-server/modules/promotion/referrals/contracts.ts";

export interface StoredReferralCode extends ReferralCode { workspaceId: string; revokedAt: number | null }
export interface PromotionReferralsRepo {
  actorFailure(actor: PromotionActor): Promise<PromotionFailure | null>;
  allocateCode(input: { actor: PromotionActor; referralCodeId: string; code: string; now: number }): Promise<void>;
  readCode(input: { userId: string }): Promise<StoredReferralCode | null>;
  counts(input: { userId: string }): Promise<{ registered: number; verified: number }>;
  list(input: { actor: PromotionActor; page?: { limit?: number; cursor?: string } }): Promise<PromotionPage<ReferralListItem>>;
  isLiveCode(input: { code: string }): Promise<boolean>;
}
