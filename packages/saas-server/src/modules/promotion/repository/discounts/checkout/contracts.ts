import type { CheckoutDiscountAdmission } from "@xsaas/saas-server/modules/promotion/discounts/checkout/contracts.ts";
import type { PromotionUsage, CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";


export interface CheckoutAdmissionRepo {
  get(input: { scopeKey: string; requestKey: string }): Promise<CheckoutDiscountAdmission | null>;
  insert(input: { admission: Omit<CheckoutDiscountAdmission, "admissionId"> }): Promise<CheckoutDiscountAdmission | null>;
  link(input: { admissionId: string; providerObjectId: string }): Promise<boolean>;
  usage(input: { campaignIds: string[]; actorId: string }): Promise<Record<string, PromotionUsage>>;
}
export interface CheckoutOfferRepo {
  listActiveCampaigns(input: { campaignId?: string; limit: number }): Promise<Array<{ state: "active"; campaignId: string; revision: number; terms: CampaignTerms; publishedAt: number }>>;
  readActor(input: { actorId: string }): Promise<{ verified: boolean; bannedAt: Date | null; createdAt: Date; workspaceId: string | null } | null>;
}
