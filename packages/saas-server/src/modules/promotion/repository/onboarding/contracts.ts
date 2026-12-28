import type { ReferralRegistration } from "@xsaas/saas-server/modules/promotion/referrals/contracts.ts";
import type { OnboardingEnrollment, OnboardingOffer } from "@xsaas/saas-server/modules/promotion/onboarding/contracts.ts";

export interface StoredOnboardingRegistration extends ReferralRegistration {
  registrationId: string;
  offersJson: OnboardingOffer[] | null;
  verified: boolean;
  suspended: boolean;
}
export type NewOnboardingEnrollment = Omit<OnboardingEnrollment, "enrollmentId" | "claimId" | "rejectionCode">;
export interface OnboardingRepo {
  readRegistration(input: { userId: string }): Promise<StoredOnboardingRegistration | null>;
  saveEnrollments(input: { userId: string; workspaceId: string; enrollments: NewOnboardingEnrollment[] }): Promise<void>;
  listEnrollments(input: { userId: string }): Promise<OnboardingEnrollment[]>;
  recordRejection(input: { enrollmentId: string; code: string }): Promise<void>;
  complete(input: { userId: string; now: number }): Promise<void>;
  touch(input: { userId: string; now: number }): Promise<void>;
  listPending(input: { limit: number }): Promise<string[]>;
}
