import type Stripe from "stripe";
import type { BillingInterval } from "@xsaas/saas-server/modules/billing/subscriptions/model.ts";
import type { BillingTarget, DefinitionRef, ProductDefinition } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { ProviderScope, ProviderScopeConfiguration } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";

import type { PromotionActor } from "@xsaas/saas-server/modules/promotion/contracts.ts";

/** Server-verified price and buyer context; browser input supplies only selection and requestKey. */
export interface CheckoutDiscountContext {
  target: BillingTarget;
  actorId: string;
  actor?: PromotionActor;
  registeredAt?: number;
  scope: ProviderScope;
  productRef: DefinitionRef;
  productId: string;
  priceId: string;
  price: ProductDefinition["price"];
  quantity: number;
  customerId?: string;
  selection?: CheckoutDiscountSelection;
}

export interface CheckoutDiscountSelection {
  code?: string;
  campaignId?: string;
  ruleKey?: string;
}

/** Expected amounts describe the base subtotal only; provider facts own actual tax and cash. */
export interface CheckoutDiscountSnapshot extends ProviderScope {
  campaignId: string;
  campaignRevision: number;
  ruleKey: string;
  actorId: string;
  campaignClaimLimit: number;
  userClaimLimit: number;
  userPeriodClaimLimit?: number;
  periodKey?: string;
  combinesWithReferral?: boolean;
  resourceId: string;
  couponId: string;
  promotionCodeId: string | null;
  productRef: DefinitionRef;
  productId: string;
  priceId: string;
  interval: "month" | "year" | null;
  quantity: number;
  currency: string;
  baseAmountMinor: number;
  expectedDiscountMinor: number;
  expectedTotalMinor: number;
  admittedAt: number;
  createBefore: number;
}

export interface CheckoutDiscountAdmission {
  admissionId: string;
  scopeKey: string;
  requestKey: string;
  requestPayload: string;
  checkoutContext: CheckoutDiscountContext | null;
  snapshot: CheckoutDiscountSnapshot | null;
  providerObjectId: string | null;
  createdAt: number;
}

type CheckoutDiscountFailure = "not_found" | "not_active" | "not_ready" | "not_eligible" | "ambiguous" | "invalid_input" | "limit_reached";
export type CheckoutDiscountPreview = { ok: true; snapshot: CheckoutDiscountSnapshot | null }
  | { ok: false; code: CheckoutDiscountFailure };

/** Authorization belongs to the billing caller. Replay reads the receipt before current activity. */
export interface CheckoutDiscountService {
  preview(input: CheckoutDiscountContext): Promise<CheckoutDiscountPreview>;
  admit(input: { context: CheckoutDiscountContext; requestKey: string; requestPayload: string }): Promise<CheckoutDiscountAdmission>;
  getAdmission(input: { target: BillingTarget; requestKey: string; requestPayload: string }): Promise<CheckoutDiscountAdmission | null>;
  linkProvider(input: { admissionId: string; providerObjectId: string }): Promise<void>;
}

export interface LegacyCheckoutRequest {
  teamId: string;
  actorId: string;
  planId: string;
  interval: BillingInterval;
  requestKey: string;
  discount?: CheckoutDiscountSelection;
}

export interface LegacyCheckoutDependencies {
  discounts: CheckoutDiscountService;
  resolveActor: (input: { actorId: string }) => Promise<{ actor: PromotionActor; registeredAt: number }>;
  resolveProduct: (input: { priceId: string; interval: BillingInterval }) => ProductDefinition | null;
  billingConfig: () => ProviderScopeConfiguration;
  now: () => number;
}
export interface LegacyCheckoutService {
  admit(input: { input: LegacyCheckoutRequest; stripe: Stripe; priceId: string; customerId: string }): Promise<CheckoutDiscountAdmission>;
  createSubscription(input: { stripe: Stripe; admission: CheckoutDiscountAdmission }): Promise<Stripe.Subscription>;
  verifyScope(input: { stripe: Stripe; admission: CheckoutDiscountAdmission }): Promise<void>;
}
