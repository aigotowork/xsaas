/** @aiPurpose Describe trusted staff subscription risk and immediate cancellation capabilities. */
import type { BillingInterval, TeamPlan } from "@xsaas/saas-server/modules/billing/subscriptions/model.ts";

export interface TeamOpenInvoices {
  count: number;
  /** Stripe's smallest currency unit, summed across the listed invoices. */
  totalAmount: number;
  /** Null when there are no open invoices, so no currency to name. */
  currency: string | null;
}

export interface TeamBillingRisk {
  teamId: string;
  teamName: string;
  teamSlug: string;
  /** Resolved display plan ID, paired with plan; never a purchase input. */
  planId: TeamPlan["id"];
  plan: TeamPlan;
  interval: BillingInterval | null;
  subscriptionStatus: string | null;
  stripeSubscriptionId: string | null;
  /** Every member of the team, the banned owner included; the UI subtracts them. */
  memberCount: number;
  /**
   * What stops being collected automatically when the subscription is cancelled. Stripe stops
   * `auto_advance` on every finalized invoice of the CUSTOMER, not only the subscription's, so
   * this is the honest number to put in front of staff.
   */
  openInvoices: TeamOpenInvoices;
}

/** @aiPurpose Supply billing impact and immediate, idempotent cancellation to authorized staff workflows. @aiUsage Call only after the browser or internal API staff guard. Cancellation never refunds or restores a trial. */
export interface TeamBillingAdministration {
  getTeamBillingRisk(input: { teamId: string }): Promise<TeamBillingRisk>;
  cancelTeamSubscriptionAsAdmin(input: TeamSubscriptionCancellation): Promise<AdminCancelResult>;
}

export interface TeamSubscriptionCancellation {
  teamId: string;
  reason: string;
  subscriptionId?: string;
}

export interface AdminCancelResult {
  cancelled: boolean;
}
