/** @aiPurpose Declare card-first trial completion and retained-attempt recovery. */
import type { TeamPlanId } from "@xsaas/app/config/constants/plans.ts";
import type { TrialReservationRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
export interface CompleteTrialSubscriptionInput {
  teamId: string;
  userId: string;
  actingUserEmail: string | null;
  setupIntentId: string;
}

/** @aiPurpose Complete or settle a once-per-user/team trial. @aiUsage Trusted authorized billing actions and scheduler only. Unknown provider outcomes retain the exact reservation and idempotency key; only proven rejection/settlement releases them. */
export interface TeamTrialService {
  completeTrialSubscription(input: CompleteTrialSubscriptionInput): Promise<void>;
  settleStaleTrialReservations(input?: { now?: Date; limit?: number }): Promise<number>;
}

export interface TrialSubscription { id: string; status: string }
export interface TrialSetupIntent {
  customerId: string | null;
  paymentMethodId: string | null;
  status: string;
  metadata: Record<string, string>;
}
export interface TrialSubscriptionInputs {
  id: string; teamId: string; customerId: string; priceId: string; paymentMethodId: string; trialDays: number;
}
/** @aiPurpose Preserve provider receipts through reconciliation and distinguish known rejection from unknown results. */
export interface TrialBilling<Subscription extends TrialSubscription> {
  retrieveSetupIntent(id: string): Promise<TrialSetupIntent>;
  createSubscription(input: TrialSubscriptionInputs): Promise<Subscription>;
  retrieveSubscription(id: string): Promise<Subscription>;
  cancelSubscription(id: string): Promise<Subscription>;
  ensureCustomer(input: { teamId: string; actingUserEmail: string | null }): Promise<string>;
  settleRecordedSubscription(input: { teamId: string; recordedSubscriptionId: string }): Promise<unknown>;
  claimTeamSubscription(input: { teamId: string; subscriptionId: string }): Promise<boolean>;
  reconcileSubscription(input: { subscription: Subscription }): Promise<unknown>;
  markUserTrialUsed(userId: string): Promise<unknown>;
  getPlanTerms(input: { planId: TeamPlanId; interval: "month" | "year" }): { trialDays: number; priceId: string };
  hasEnded(subscription: TrialSubscription): boolean;
  consumedTrial(subscription: TrialSubscription): boolean;
  isDefiniteFailure(error: unknown): boolean;
  isPaymentMethodRejection(error: unknown): boolean;
  isMissing(error: unknown): boolean;
}
export interface TeamTrialDependencies<Subscription extends TrialSubscription> {
  repo: TrialReservationRepo;
  billing: TrialBilling<Subscription>;
  now: () => Date;
}
