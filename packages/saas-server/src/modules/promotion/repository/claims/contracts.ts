import type { PromotionClaim, PromotionClaimInput, PromotionClaimReceipt, PromotionFailure, PromotionFactClaimInput, PromotionPage, PromotionPageInput, PromotionResult, PromotionRule, PromotionUsage } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { AdmissionInput, AdmissionPlan, PromotionClaimContext } from "@xsaas/saas-server/modules/promotion/claims/model.ts";

export interface PromotionClaimsRepo {
  findRequest(input: { actorUserId: string; requestKey: string }): Promise<{ parameters: string; claim: PromotionClaim } | null>;
  readReceipt(input: { claim: PromotionClaim; replayed: boolean }): Promise<PromotionClaimReceipt>;
  readLatest(input: { actor: { userId: string }; campaignId: string; ruleKey: string }): Promise<PromotionClaim | null>;
  readContext(input: AdmissionInput): Promise<PromotionResult<PromotionClaimContext>>;
  readFactHold(input: { input: PromotionFactClaimInput; revision: number }): Promise<boolean | null>;
  readUsage(input: { input: PromotionClaimInput; rule: PromotionRule }): Promise<PromotionUsage & { alreadyClaimed: number }>;
  codeFailure(input: { input: PromotionClaimInput; rule: PromotionRule; timestamp: number }): Promise<PromotionFailure | undefined>;
  commit(input: { plan: AdmissionPlan; claimId: string }): Promise<boolean>;
  hasAdmission(input: { admissionKey: string }): Promise<boolean>;
  getMine(input: { actor: { userId: string }; claimId: string }): Promise<PromotionClaimReceipt | null>;
  getLatestForRule(input: { actor: { userId: string }; campaignId: string; ruleKey: string }): Promise<PromotionClaimReceipt | null>;
  listMine(input: { actor: { userId: string }; page?: PromotionPageInput }): Promise<PromotionPage<PromotionClaim>>;
}
