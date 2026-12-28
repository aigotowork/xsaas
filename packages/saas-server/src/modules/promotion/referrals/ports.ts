/** @aiPurpose Referral ownership, code allocation and masked history persistence. */
import type { ReferralCandidate } from "./contracts";
import type { PromotionReferralsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
export interface PromotionReferralsDependencies { repo: PromotionReferralsRepo; now: () => number; newId: () => string }
export type { StoredReferralCode } from "@xsaas/saas-server/modules/promotion/repository/index.ts";

export interface ReferralCandidateStore {
  read(): Promise<ReferralCandidate | null>;
  write(input: ReferralCandidate): Promise<void>;
}
