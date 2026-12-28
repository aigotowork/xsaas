/** @aiPurpose Staff purchase, payment, fulfillment, subscription and object lookup projections. */
import type { BillingTarget, DefinitionRef } from "../catalog/contracts";
import type { PaymentFact, ProviderScope, Purchase } from "../commerce/contracts";
import type { Fulfillment } from "../fulfillment/contracts";
import type { FulfillmentCounts, FulfillmentPhase } from "../commerce/fulfillment-summary";
import type { BillingQueryInput, BillingQueryScope } from "./contracts";

export interface BillingProviderLookup extends ProviderScope {
  kind: "session" | "customer" | "subscription" | "item" | "invoice" | "payment_intent" | "charge" | "event" | "price" | "product";
  id: string;
}

export interface PurchaseQueryInput extends BillingQueryInput {
  purchaseId?: string;
  productRef?: DefinitionRef;
  status?: Purchase["status"];
  actorEmail?: string;
  memberEmail?: string;
  provider?: BillingProviderLookup;
}

export interface PurchaseQueryRecord {
  purchase: Purchase;
  actorEmail: string | null;
  workspaceName: string | null;
  fulfillments: FulfillmentCounts;
  reviewRequired: boolean;
  paymentProcessingPending: boolean;
}

export interface PurchaseLookupInput {
  purchaseId: string;
  scope: BillingQueryScope;
}

export interface PaymentFactQueryInput extends BillingQueryInput {
  purchaseId: string;
  coverageKey?: string;
  status?: PaymentFact["status"];
}

export interface PaymentFactQueryRecord {
  id: string;
  purchaseId: string;
  fact: PaymentFact;
  createdAt: number;
  processedAt: number | null;
  nextAttemptAt: number | null;
}

export interface FulfillmentQueryInput extends BillingQueryInput {
  fulfillmentId?: string;
  sourceId?: string;
  sourceKind?: "purchase" | "admin";
  packageRef?: DefinitionRef;
  effectId?: string;
  status?: Fulfillment["status"];
  code?: string;
  timeField?: "createdAt" | "dueAt" | "updatedAt";
  paymentFactId?: string;
}

export interface FulfillmentQueryRecord extends Fulfillment {
  target: BillingTarget;
  dueAt: number;
  nextAttemptAt: number | null;
  createdAt: number;
  updatedAt: number;
  attemptCount: number;
  lastAttempt: Fulfillment["attempts"][number] | null;
  phase: FulfillmentPhase;
}

export interface FulfillmentAttemptQueryInput extends BillingQueryInput {
  fulfillmentId: string;
}

export interface SubscriptionQueryInput extends BillingQueryInput {
  source?: "native" | "legacy" | "all";
  subscriptionId?: string;
  customerId?: string;
  status?: string;
}

export interface SubscriptionQueryRecord {
  id: string;
  source: "native_purchase" | "legacy_team_subscription";
  target: BillingTarget;
  subscriptionId: string;
  subscriptionItemId: string | null;
  customerId: string | null;
  status: string | null;
  productRef: DefinitionRef | null;
  purchaseId: string | null;
  interval: string | null;
  accessExpiresAt: number | null;
  cancelAt: number | null;
  cancelAtPeriodEnd: boolean | null;
  providerScope: ProviderScope | null;
  createdAt: number;
}

export type BillingObjectLookupInput = BillingQueryInput & {
  selector:
    | { kind: "purchase" | "fulfillment" | "operation" | "grant" | "bucket" | "fact"; id: string }
    | { kind: "provider"; object: BillingProviderLookup };
};

export interface BillingObjectReference {
  kind: "purchase" | "fulfillment" | "operation" | "grant" | "bucket" | "fact";
  id: string;
  target: BillingTarget;
  purchaseId: string | null;
}
