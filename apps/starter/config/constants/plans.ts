import plansData from "./plans.json";

import { z } from "@xsaas/saas-server/contracts/validation.ts";

// Plain-data plan catalog — the single source of truth shared by client components,
// server code, tests, and the `pnpm stripe:setup` script (which imports the JSON directly).
// No env access here: Stripe price IDs live server-only in `src/lib/billing/subscriptions/prices.ts`.

import type { BillingInterval, TeamPlan } from "@xsaas/saas-server/modules/billing/subscriptions/model.ts";
export type { BillingInterval, TeamPlan, TeamPlanLimits } from "@xsaas/saas-server/modules/billing/subscriptions/model.ts";

const teamPlanSchema = z.object({
  id: z.string(),
  name: z.string(),
  amount: z.number(),
  currency: z.string(),
  interval: z.enum(["month", "year"]),
  trialDays: (z.number().int().min(1)).optional(),
  limits: z.object({ seats: z.number(), projects: z.number() }),
});

const planCatalogSchema = z.object({
  yearlyDiscountPercent: (z.number().int().min(0).max(99)).optional(),
  plans: z.record(z.string(), teamPlanSchema),
});

// The `as` casts below are unchecked over JSON; catch malformed catalog edits (e.g.
// "interval": "monthly") at module init in dev/test instead of at Stripe call time.
if (process.env.NODE_ENV !== "production") {
  planCatalogSchema.parse(plansData);
}

export const TEAM_PLANS = plansData.plans as Record<string, TeamPlan>;

export type TeamPlanId = keyof typeof plansData.plans;

// Yearly billing knob: set to offer every monthly paid plan as a yearly subscription at
// this percentage off (0 = yearly offered at no discount); remove the key from
// plans.json to keep billing monthly-only.
export const YEARLY_DISCOUNT_PERCENT: number | null =
  (plansData as { yearlyDiscountPercent?: number }).yearlyDiscountPercent ?? null;

export const IS_YEARLY_BILLING_ENABLED = YEARLY_DISCOUNT_PERCENT !== null;

// Intervals a subscription can be created with; drives schema validation so "year"
// inputs are rejected outright when yearly billing is not configured.
export const AVAILABLE_BILLING_INTERVALS: [BillingInterval, ...BillingInterval[]] =
  IS_YEARLY_BILLING_ENABLED ? ["month", "year"] : ["month"];

export const DEFAULT_PLAN_ID = "free" satisfies TeamPlanId;

export const TEAM_PLAN_IDS = Object.keys(TEAM_PLANS) as TeamPlanId[];

// Paid plans are the ones that create a Stripe subscription (amount > 0).
export const PAID_PLAN_IDS = TEAM_PLAN_IDS.filter((id) => TEAM_PLANS[id].amount > 0);

function isTeamPlanId(value: string | null | undefined): value is TeamPlanId {
  return typeof value === "string" && value in TEAM_PLANS;
}

// Coalesce any stored planId (including null on legacy rows) to a concrete plan.
export function getPlan(planId: string | null | undefined): TeamPlan {
  return isTeamPlanId(planId) ? TEAM_PLANS[planId] : TEAM_PLANS[DEFAULT_PLAN_ID];
}

// Derived yearly amount for any monthly amount (plans and add-ons alike), in the
// currency's smallest unit. Keep the formula in sync with scripts/stripe-setup.mjs,
// which provisions the matching Stripe prices from the JSON catalogs.
export function deriveYearlyAmount(monthlyAmount: number): number {
  return Math.round((monthlyAmount * 12 * (100 - (YEARLY_DISCOUNT_PERCENT ?? 0))) / 100);
}

function getYearlyAmount(plan: TeamPlan): number {
  if (plan.interval === "year") {
    return plan.amount;
  }
  return deriveYearlyAmount(plan.amount);
}

export function getPlanAmount({ plan, interval }: { plan: TeamPlan; interval: BillingInterval }): number {
  return interval === "year" ? getYearlyAmount(plan) : plan.amount;
}
