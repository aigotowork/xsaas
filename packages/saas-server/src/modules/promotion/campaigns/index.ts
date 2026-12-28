/** @aiPurpose Expose campaign policy and its explicit D1 adapter. */
export { createPromotionCampaignsService } from "./service";
export { validateCampaignPackage } from "./catalog";
export type { PromotionCampaignsDependencies } from "./ports";
export type { PromotionCampaignRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
export type { PromotionCampaignsService, CampaignRevision, CampaignTerms, PromotionCampaign } from "../contracts";
