/** @aiPurpose Supply current identity and only the native customer capabilities. */
import type { PromotionActor, PromotionCampaignsService } from "../contracts";
import type { PromotionCheckInsService } from "../check-ins/contracts";
import type { PromotionCodesService } from "../codes/contracts";
import type { PromotionOnboardingService } from "../onboarding/contracts";
import type { PromotionReferralsService } from "../referrals/contracts";
import type { PromotionRewardsService } from "../rewards/contracts";
export interface PromotionCustomerAccess {
  readActor(): Promise<PromotionActor>;
  requireActor(): Promise<PromotionActor>;
}
export interface PromotionCustomerDependencies {
  access: PromotionCustomerAccess;
  campaigns: Pick<PromotionCampaignsService, "listPublished">;
  checkIns: PromotionCheckInsService;
  codes: Pick<PromotionCodesService, "redeem">;
  onboarding: Pick<PromotionOnboardingService, "listMyProgress">;
  referrals: Pick<PromotionReferralsService, "getMySummary" | "listMyReferrals">;
  rewards: Pick<PromotionRewardsService, "listMine">;
}
