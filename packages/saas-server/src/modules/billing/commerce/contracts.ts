import type { BillingTarget, DefinitionRef, ProductDefinition } from "../catalog/contracts";
import type { CheckoutDiscountSelection, CheckoutDiscountSnapshot } from "@xsaas/saas-server/modules/promotion/discounts/checkout/contracts.ts";

export interface ProviderScope {
  provider: "stripe";
  accountId: string;
  mode: "test" | "live";
}

export interface ProviderScopeConfiguration {
  /** Optional account pin; a verified scope always carries the provider's actual account ID. */
  accountId?: string;
  mode: ProviderScope["mode"];
  scopeValid: boolean;
}

export interface PaymentBinding extends ProviderScope {
  productRef: DefinitionRef;
  productId: string;
  priceId: string;
  verifiedPrice: ProductDefinition["price"];
}

export type ProductReadiness =
  | { status: "ready"; binding: PaymentBinding }
  | { status: "unbound" | "blocked"; code: CommerceFailure };

type CommerceFailure = "binding_missing" | "binding_conflict" | "price_mismatch"
  | "product_not_for_sale" | "invalid_quantity" | "request_conflict" | "purchase_not_found"
  | "provider_object_mismatch" | "invalid_coverage" | "rule_missing" | "invalid_grant"
  | "fulfillment_not_found" | "grant_not_found" | "provider_unavailable";

export interface Purchase {
  id: string;
  target: BillingTarget;
  productRef: DefinitionRef;
  binding: PaymentBinding;
  quantity: number;
  actorId: string;
  requestKey: string;
  createdAt: number;
  status: "pending" | "paid" | "canceled" | "refunded" | "disputed";
  checkoutSessionId: string | null;
  checkoutUrl: string | null;
  customerId: string | null;
  subscriptionId: string | null;
  subscriptionItemId: string | null;
  cancelAt: number | null;
  discountSnapshot?: CheckoutDiscountSnapshot | null;
}

export interface StartCheckoutInput {
  target: BillingTarget;
  productRef: DefinitionRef;
  quantity: number;
  actorId: string;
  requestKey: string;
  returnUrl: string;
  discount?: CheckoutDiscountSelection;
}

export interface CheckoutProvider {
  scope: ProviderScope;
  createCheckout(input: {
    purchase: Purchase;
    returnUrl: string;
    idempotencyKey: string;
  }): Promise<{
    sessionId: string;
    url: string;
    customerId: string | null;
    subscriptionId: string | null;
    subscriptionItemId: string | null;
  }>;
}

// Only a signature-verified adapter may supply facts. Beneficiaries never come from metadata.
export interface PaymentFact extends ProviderScope {
  eventId: string;
  objectId: string;
  checkoutSessionId?: string;
  customerId: string;
  subscriptionId?: string;
  subscriptionItemId?: string;
  invoiceId?: string;
  paymentIntentId?: string;
  chargeId?: string;
  reversal?: { amountMinor: number; totalMinor: number; requiresReview: boolean };
  productId: string;
  priceId: string;
  coverageKey: string;
  quantity: number;
  status: "pending" | "paid" | "canceled" | "refunded" | "disputed";
  coverageStart: number;
  coverageEnd: number | null;
  anchor: number;
  occurredAt: number;
}

export interface CheckoutResult {
  purchase: Purchase;
  payment: Purchase["status"];
  url: string | null;
}

export interface PurchaseSummary extends Pick<Purchase, "id" | "target" | "productRef" | "quantity" | "createdAt" | "status"> {
  fulfillmentStatus: "pending" | "blocked" | "processing" | "succeeded";
  reviewRequired: boolean;
  orderFacts: import("./orders/contracts").PurchaseOrderFacts;
}
