/** @aiPurpose Consume trusted Billing history and durable Promotion receipts without assembling either domain. */
import type { PaymentHistoryProgress, TrustedPaymentReader } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import type { PromotionClaimsService } from "../contracts";
import type { PromotionOnboardingService } from "../onboarding/contracts";
import type { PromotionRewardsService } from "../rewards/contracts";
import type { ReferralPaymentRepo, ReferralPaymentRecoveryRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
export interface ReferralPaymentRecoveryDependencies {
  repo: ReferralPaymentRepo;
  recovery: ReferralPaymentRecoveryRepo;
  claims: Pick<PromotionClaimsService, "claimFromFact">;
  rewards: Pick<PromotionRewardsService, "reverse" | "hold">;
  onboarding: Pick<PromotionOnboardingService, "getReferralPaymentEnrollments">;
  payments: Pick<TrustedPaymentReader, "listPayments" | "getPaymentEvidence">;
  syncHistory(input: { buyerId: string; now: number; restart?: boolean }): Promise<PaymentHistoryProgress>;
  now: () => number;
}
