/** @aiPurpose Supply durable onboarding facts, personal workspace establishment and the trusted clock. */
import type { OnboardingRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import type { PromotionClaimsService } from "../contracts";
export interface PromotionOnboardingDependencies {
  claims: Pick<PromotionClaimsService, "claim" | "getMine">;
  repo: OnboardingRepo;
  ensureWorkspace: (input: { userId: string }) => Promise<{ id: string } | null>;
  now: () => number;
}
export type { NewOnboardingEnrollment, StoredOnboardingRegistration } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
