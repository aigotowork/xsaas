/** @aiPurpose Own persisted trial attempt values and their stable idempotency matching rule. */
export interface TrialReservationOwner { teamId: string; userId: string }
export interface TrialAttemptParams extends TrialReservationOwner {
  setupIntentId: string;
  planId: string;
  interval: string;
  customerId: string;
  paymentMethodId: string;
  priceId: string;
  trialDays: number;
}
export interface TrialAttempt extends TrialAttemptParams { id: string; isResume: boolean }
export interface TrialReservation extends TrialAttemptParams {
  id: string;
  createdAt: Date;
  stripeSubscriptionId: string | null;
  orphanedSubscriptionId: string | null;
}

