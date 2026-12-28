/** @aiPurpose Stable referral attribution and privacy-safe customer projections. */
import type { PromotionActor, PromotionPage, PromotionPageInput, PromotionResult } from "../contracts";
export type { ReferralCandidate, ReferralRegistration, PromotionAccountSelector, PromotionRegistrationInput } from "./model";

export interface ReferralCode { code: string; createdAt: number }
/** @aiPurpose Historical invitation counts plus current sharing state. @aiUsage Hide share actions when codeActive is false; capture and registration still revalidate in D1. */
export interface ReferralSummary { code: string; codeActive: boolean; registered: number; verified: number }
export interface ReferralListItem { referralId: string; displayName: string; registeredAt: number; verifiedAt: number | null }

/** @aiPurpose User-scoped referral operations. @aiUsage Actor comes from auth; no invitee email, account ID or purchases are exposed. */
export interface PromotionReferralsService {
  getMyCode(input: { actor: PromotionActor }): Promise<PromotionResult<ReferralCode>>;
  getMySummary(input: { actor: PromotionActor }): Promise<PromotionResult<ReferralSummary>>;
  listMyReferrals(input: { actor: PromotionActor; page?: PromotionPageInput }): Promise<PromotionPage<ReferralListItem>>;
}

export interface PromotionReferralCandidates {
  read(input?: { explicitCode?: string }): Promise<string | null>;
  capture(input: { code: string; explicit?: boolean }): Promise<boolean>;
}
