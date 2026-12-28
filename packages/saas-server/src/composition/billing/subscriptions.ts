/** @aiPurpose Select subscription persistence and provider resources at the application boundary. */
import "server-only";
import { cache } from "react";
import { createBillingInvocation, requireApplicationBilling } from "./application";
import type { BillingInvocation } from "./contracts";
import type { BillingSubscriptions } from "@xsaas/saas-server/modules/billing/subscriptions/contracts.ts";
export type { TeamSubscriptionEffects } from "@xsaas/saas-server/modules/billing/subscriptions/service.ts";
export function createApplicationBillingSubscriptions(input: Partial<BillingInvocation> = {}): BillingSubscriptions {
  return requireApplicationBilling().createSubscriptions(createBillingInvocation(input));
}
export const getTeamSubscription = cache((teamId: string) => createApplicationBillingSubscriptions().getTeamSubscription(teamId));
export const claimTeamSubscription: BillingSubscriptions["claimTeamSubscription"] = (input) => createApplicationBillingSubscriptions().claimTeamSubscription(input);
export const isTrialEligible: BillingSubscriptions["isTrialEligible"] = (input) => createApplicationBillingSubscriptions().isTrialEligible(input);
export const markUserTrialUsed: BillingSubscriptions["markUserTrialUsed"] = (input) => createApplicationBillingSubscriptions().markUserTrialUsed(input);
export const reconcileTeamFromSubscription: BillingSubscriptions["reconcileTeamFromSubscription"] = (input) => createApplicationBillingSubscriptions().reconcileTeamFromSubscription(input);
export const settleRecordedSubscription: BillingSubscriptions["settleRecordedSubscription"] = (input) => createApplicationBillingSubscriptions().settleRecordedSubscription(input);
export const syncStripeCustomerName: BillingSubscriptions["syncStripeCustomerName"] = (input) => createApplicationBillingSubscriptions().syncStripeCustomerName(input);
