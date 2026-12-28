/** @aiPurpose Hold referral attribution facts independent of the Promotion services. */
export interface ReferralCandidate { code: string; capturedAt: number }

export interface ReferralRegistration {
  userId: string;
  method: "password" | "google" | "github" | "oidc";
  registeredAt: number;
  verifiedAt: number | null;
  personalWorkspaceId: string | null;
  referrerUserId: string | null;
  referrerWorkspaceId: string | null;
  referralCode: string | null;
  processedAt: number | null;
}
export interface PromotionAccountSelector { userId?: string; userEmail?: string }
export interface PromotionRegistrationInput extends PromotionAccountSelector {
  method: ReferralRegistration["method"];
  candidate: string | null;
  registeredAt?: number;
}
