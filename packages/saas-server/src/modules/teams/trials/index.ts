/** @aiPurpose Expose the independent once-per-user/team trial lifecycle and explicit adapters. */
export type { TeamTrialService, CompleteTrialSubscriptionInput, TrialBilling, TrialSubscription, TeamTrialDependencies } from "./contracts";
export type { TrialReservation, TrialAttempt, TrialAttemptParams } from "./model/index";
export { createTeamTrialService } from "./service";
export { createStripeTrialBilling } from "./adapters/stripe";
