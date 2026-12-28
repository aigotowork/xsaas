/** @aiPurpose Persistence and validation capabilities for campaign releases. */
import type { PromotionRewardTerms } from "../contracts";
import type { CampaignCheckoutValidationInput } from "./checkout";
import type { PromotionCampaignRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
export interface PromotionCampaignsDependencies {
  repo: PromotionCampaignRepo;
  validatePackage: (input: { reward: PromotionRewardTerms }) => boolean | Promise<boolean>;
  validateCheckout: (input: CampaignCheckoutValidationInput) => boolean | Promise<boolean>;
  now: () => number;
}
