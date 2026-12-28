/** @aiPurpose Pure subscription mirror facts and conditional snapshot intent. */

import type { LegacyBillingTeam } from "../entitlements/contracts";
export interface SubscriptionTeam extends LegacyBillingTeam {
  id: string; name: string; billingEmail: string | null; stripeCustomerId: string | null;
  stripeSubscriptionId: string | null; trialUsedAt: Date | null; cancelAtPeriodEnd: number;
}
export interface SubscriptionProjection extends LegacyBillingTeam {
  stripeSubscriptionId: string | null; cancelAtPeriodEnd: number; trialUsedAt?: Date;
}
