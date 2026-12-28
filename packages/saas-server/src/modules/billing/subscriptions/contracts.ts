/** @aiPurpose Declare subscription orchestration and its native provided API. */
import type Stripe from "stripe";
import type { TeamPlanId } from "@xsaas/app/config/constants/plans.ts";
import type { TeamPlan, BillingInterval, TeamAddonQuantities } from "./model";
/** Required post-write refresh; failures propagate after the durable snapshot. */
export interface TeamSubscriptionEffects { enqueueTeamSessionsRefresh(teamId: string): Promise<void> }
export interface TeamSubscriptionView {
  planId: TeamPlanId; plan: TeamPlan; status: Stripe.Subscription.Status | null; interval: BillingInterval | null;
  addons: TeamAddonQuantities; planExpiresAt: Date | null; stripeSubscriptionId: string | null; cancelAtPeriodEnd: boolean; needsPaymentAction: boolean;
}
export interface BillingSubscriptions {
  claimTeamSubscription(input: { teamId: string; subscriptionId: string }): Promise<boolean>;
  settleRecordedSubscription(input: { teamId: string; recordedSubscriptionId: string; effects: TeamSubscriptionEffects }): Promise<void>;
  ensureStripeCustomer(input: { teamId: string; actingUserEmail?: string | null }): Promise<string>;
  syncStripeCustomerName(input: { stripeCustomerId: string | null; name: string }): Promise<void>;
  isTrialEligible(input: { teamId: string; userId: string }): Promise<boolean>;
  markUserTrialUsed(userId: string): Promise<void>;
  reconcileTeamFromSubscription(input: { subscription: Stripe.Subscription; effects: TeamSubscriptionEffects }): Promise<string | null>;
  getTeamSubscription(teamId: string): Promise<TeamSubscriptionView>;
}
