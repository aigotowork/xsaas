/** @aiPurpose Own subscription plan values independently of an installed application catalog. */
export type BillingInterval = "month" | "year";

// IDs can outlive a catalog entry, including an application with no installed add-ons.
export type TeamAddonId = string;
export type TeamAddonQuantities = Record<TeamAddonId, number>;

export interface TeamPlanLimits {
  seats: number;
  projects: number;
}

export interface TeamPlan {
  id: string;
  name: string;
  /** Amount in the currency's smallest unit. */
  amount: number;
  currency: string;
  interval: BillingInterval;
  /** Omitted or zero means no trial. */
  trialDays?: number;
  limits: TeamPlanLimits;
}
