import type { CampaignRevision, CampaignState, PromotionClaimInput, PromotionDecision, PromotionFactClaimInput, PromotionRule } from "../contracts";
import type { RewardOccurrence } from "../rewards/planning";

export type AdmissionInput = PromotionClaimInput | PromotionFactClaimInput;
export interface ClaimEnrollment {
  enrollmentId: string; userId: string; campaignId: string; campaignRevision: number; ruleKey: string;
  targetUserId: string; workspaceId: string; sourceId: string; startsAt: number; paymentsUntil: number | null;
}
export interface PromotionClaimContext { enrollment: ClaimEnrollment | null; revision: CampaignRevision; state: CampaignState }
export interface AdmissionContext extends PromotionClaimContext { rule: PromotionRule }
export interface AdmissionPlan extends AdmissionContext {
  input: AdmissionInput; decision: PromotionDecision; occurrences: RewardOccurrence[]; budgetUnits: number;
  committedTerms: boolean; isPaymentFact: boolean; initialRewardHold: boolean; timestamp: number;
}
