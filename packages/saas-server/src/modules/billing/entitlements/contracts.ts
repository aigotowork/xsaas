import type { BillingInterval, TeamAddonQuantities } from "../subscriptions/model.ts";
import type Stripe from "stripe";
import type { BillingTarget, DefinitionRef } from "../catalog/contracts";

export interface ActiveGrant {
  id: string;
  target: BillingTarget;
  packageRef: DefinitionRef;
  entitlementRef: DefinitionRef;
  effectId: string;
  kind: "feature" | "capacity" | "period_quota" | "credit_grant";
  mode: "base" | "add";
  amount: number;
  startsAt: number;
  expiresAt: number | null;
  revokedAt: number | null;
  sourceId: string;
}

export interface EffectiveEntitlement {
  ref: DefinitionRef;
  definitions: DefinitionRef[];
  kind: "feature" | "capacity" | "period_quota";
  amount: number;
  grantIds: string[];
}

export interface EntitlementSummary {
  target: BillingTarget;
  entitlements: EffectiveEntitlement[];
  grants: Array<ActiveGrant & { status: "scheduled" | "active" | "expired" | "revoked" }>;
}

export interface EntitlementCheck {
  allowed: boolean;
  code: "allowed" | "entitlement_missing" | "capacity_exceeded";
  entitlement: EffectiveEntitlement | null;
}

/** Persisted legacy subscription mirror; never interpreted as a paid native purchase. */
export interface LegacyBillingTeam {
  subscriptionPlanId: string | null;
  subscriptionStatus: Stripe.Subscription.Status | null;
  planExpiresAt: Date | null;
  subscriptionAddonIds: TeamAddonQuantities | null;
  subscriptionInterval: BillingInterval | null;
}
