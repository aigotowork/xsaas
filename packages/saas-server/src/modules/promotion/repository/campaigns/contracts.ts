import type { CampaignRevision, CampaignState, CampaignTerms, PromotionCampaign, PromotionPage, PromotionPageInput } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { CampaignRuleIdentity } from "@xsaas/saas-server/modules/promotion/campaigns/policy.ts";

export interface PromotionCampaignRepo {
  createDraft(input: { terms: CampaignTerms; now: number }): Promise<PromotionCampaign>;
  updateDraft(input: { campaignId: string; expectedVersion: number; terms: CampaignTerms; now: number }): Promise<PromotionCampaign | null>;
  releasedIdentities(input: { campaignId: string; keys: string[] }): Promise<CampaignRuleIdentity[]>;
  publish(input: { campaignId: string; expectedVersion: number; revision: number; terms: CampaignTerms; now: number }): Promise<boolean>;
  setState(input: { campaignId: string; expectedVersion: number; state: CampaignState; now: number }): Promise<PromotionCampaign | null>;
  get(input: { campaignId: string }): Promise<PromotionCampaign | null>;
  getRevision(input: { campaignId: string; revision?: number }): Promise<CampaignRevision | null>;
  list(input: { page?: PromotionPageInput }): Promise<PromotionPage<PromotionCampaign>>;
  listPublished(input: { kind?: CampaignRevision["rules"][number]["kind"]; page?: PromotionPageInput; now?: number }): Promise<PromotionPage<CampaignRevision>>;
}
