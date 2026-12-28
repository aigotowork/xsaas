/** @aiPurpose Describe subscription storage and provider effects without resolving runtime dependencies. */
import type { TeamBillingRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";

/** @aiPurpose Preserve the native provider receipt for local reconciliation. @aiUsage A missing subscription returns null; other provider failures reject and remain retryable. */
export interface TeamBillingProvider<Subscription> {
  listOpenInvoices(input: { customerId: string; limit: number }): Promise<readonly { amountDue: number; currency: string }[]>;
  cancelSubscription(input: { subscriptionId: string; reason: string }): Promise<Subscription | null>;
}

export interface TeamBillingDependencies<Subscription> {
  repo: TeamBillingRepo;
  provider: TeamBillingProvider<Subscription>;
  reconcileSubscription(input: { subscription: Subscription }): Promise<unknown>;
  settleRecordedSubscription(input: { teamId: string; recordedSubscriptionId: string }): Promise<unknown>;
}
