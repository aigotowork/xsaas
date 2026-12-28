/** @aiPurpose Describe the staff-visible local subscription facts Billing owns. */
import type { BillingInterval } from "../subscriptions/model.ts";

/** @aiPurpose Carry the current team billing risk facts without database relation or row types. */
export interface TeamBillingRiskRecord {
  id: string;
  name: string;
  slug: string;
  subscriptionPlanId: string | null;
  subscriptionInterval: BillingInterval | null;
  subscriptionStatus: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  memberCount: number;
}
