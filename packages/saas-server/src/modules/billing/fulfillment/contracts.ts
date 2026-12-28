/** @aiPurpose Fixed package effects and trusted source fulfillment commands. */
import type { BillingTarget, DefinitionRef, PackageEffect } from "../catalog/contracts";
import type { PaymentFact } from "../commerce/contracts";

export const PROMOTION_SYSTEM_ACTOR_ID = "system:promotion";

export interface PromotionGrantSource {
  kind: "promotion";
  rewardId: string;
}

/** @aiPurpose Bind one durable promotion reward to its exact original grant. @aiUsage Trusted server callers load these fields from the persisted Reward; never accept them from customer input. */
export interface GrantFromSourceInput {
  source: PromotionGrantSource;
  target: BillingTarget;
  packageRef: DefinitionRef;
  quantity: number;
  startsAt: number;
  expiresAt: number | null;
}

export interface RevokeFromSourceInput {
  source: PromotionGrantSource;
  target: BillingTarget;
}

export interface RevokeFromSourceResult extends GrantResult {
  revocations: RevokeResult[];
  requiresReview: boolean;
}

export interface GrantPackageInput {
  target: BillingTarget;
  packageRef: DefinitionRef;
  startsAt: number;
  expiresAt: number | null;
  actorId: string;
  reason: string;
  requestKey: string;
}

export interface GrantEffect {
  key: string;
  target: BillingTarget;
  packageRef: DefinitionRef;
  effect: PackageEffect;
  quantity: number;
  startsAt: number;
  anchor: number;
  expiresAt: number | null;
  periodEnd: number | null;
  quotaPeriod?: { start: number; end: number };
  sourceId: string;
  sourceKind: "purchase" | "admin" | "promotion";
  actorId: string;
  reason: string;
}

type FulfillmentStatus = "scheduled" | "pending" | "processing" | "retry_wait"
  | "blocked" | "succeeded" | "canceled";

interface FulfillmentAttempt {
  id: string;
  startedAt: number;
  endedAt: number | null;
  actorId: string;
  outcome: "processing" | "succeeded" | "retry_wait" | "blocked";
  code: string | null;
}

export interface Fulfillment {
  id: string;
  workspaceId: string;
  sourceId: string;
  status: FulfillmentStatus;
  code: string | null;
  effect: GrantEffect;
  grantId: string | null;
  attempts: FulfillmentAttempt[];
}

export interface RetryFulfillmentInput {
  workspaceId: string;
  fulfillmentId: string;
  actorId: string;
  reason: string;
  requestKey: string;
}

export interface RevokeGrantInput {
  target: BillingTarget;
  grantId: string;
  actorId: string;
  reason: string;
  requestKey: string;
}

export interface FulfillmentPage {
  items: Fulfillment[];
  nextCursor: string | null;
}

export interface PaymentResult {
  status: "pending" | "fulfilled" | "blocked" | "reversed" | "canceled";
  purchaseId: string;
  fact: PaymentFact;
  fulfillments: Fulfillment[];
}

export interface GrantPreview {
  effects: GrantEffect[];
}

export interface GrantResult {
  fulfillments: Fulfillment[];
}

export interface RevokeResult {
  grantId: string;
  reversed: number;
  held: number;
  consumed: number;
  requiresReview: boolean;
}
