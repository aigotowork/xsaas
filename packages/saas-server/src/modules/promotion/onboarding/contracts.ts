/** @aiPurpose First-verification admission, immutable gift terms and durable recovery. */
import type { CampaignRevision, CampaignTerms, PromotionActor, PromotionClaimReceipt, PromotionResult, PromotionRule } from "../contracts";

export interface OnboardingOffer { campaignId: string; campaignRevision: number; ruleKey: string; terms: CampaignTerms }

export interface OnboardingEnrollment {
  enrollmentId: string;
  userId: string;
  campaignId: string;
  campaignRevision: number;
  ruleKey: string;
  sourceKind: "onboarding" | "referral_registration" | "payment";
  sourceId: string;
  targetUserId: string;
  targetWorkspaceId: string;
  startsAt: number;
  createdAt: number;
  claimId: string | null;
  rejectionCode: string | null;
  paymentsUntil: number | null;
}
type EnrolledCampaignRevision = Omit<CampaignRevision, "publishedAt">;
export interface ReferralPaymentEnrollment { enrollment: OnboardingEnrollment; buyerWorkspaceId: string; registeredAt: number; revision: EnrolledCampaignRevision; rule: PromotionRule }
export interface OnboardingProgress {
  enrollment: OnboardingEnrollment;
  planned: number;
  succeeded: number;
  pending: number;
  blocked: number;
  canceled: number;
  nextStartsAt: number | null;
  endsAt: number | null;
}
interface OnboardingReceipt { userId: string; enrollments: OnboardingEnrollment[]; claims: PromotionClaimReceipt[]; pending: boolean }
interface OnboardingRecovery { examined: number; completed: number; pending: number; failed: number }

/** @aiPurpose Recover rewards from durable registration and verification facts. @aiUsage Trusted auth/scheduler only; existing accounts never receive retroactive registration facts. */
export interface PromotionOnboardingService {
  processVerifiedAccount(input: { userId: string; now?: number }): Promise<PromotionResult<OnboardingReceipt>>;
  recover(input: { limit?: number; now?: number }): Promise<OnboardingRecovery>;
  listMine(input: { userId: string }): Promise<OnboardingEnrollment[]>;
  getReferralPaymentEnrollments(input: { buyerUserId: string }): Promise<ReferralPaymentEnrollment[]>;
  getEnrollmentProgress(input: { actor: PromotionActor; enrollmentId: string }): Promise<OnboardingProgress | null>;
  listMyProgress(input: { actor: PromotionActor }): Promise<OnboardingProgress[]>;
}
