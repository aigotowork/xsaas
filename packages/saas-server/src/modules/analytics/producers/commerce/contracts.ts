import type Stripe from "stripe";
import type { PaymentFact, Purchase } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import type { BillingAnalyticsCheckout, BillingAnalyticsFact } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import type { AnalyticsEvent, AnalyticsPolicy, AnalyticsSourceSurface } from "../../contracts";
import type { AnalyticsContexts, AnalyticsEvents } from "../../server/contracts";
import type { CommerceRefundSelection } from "./selectors";

export interface CommerceAnalytics {
  readonly policy: AnalyticsPolicy;
  getCatalogItem(input: { productId: string; revision: number }): { item: AnalyticsPolicy["items"][number]; currency: string } | null;
  bindContext(input: { purchaseId: string; contextId: string | null }): Promise<void>;
  recordCheckout(input: { purchase: Purchase; occurredAt: number }): Promise<void>;
  recordProjection(input: { event: AnalyticsEvent; sourceKey: string; occurredAt: number; contextId: string | null; sourceSurface: AnalyticsSourceSurface }): Promise<void>;
  recordRefundSelections(input: { selections: readonly CommerceRefundSelection[]; contextId: string | null; sourceSurface: AnalyticsSourceSurface }): Promise<void>;
}

export interface CommerceAnalyticsDependencies {
  events: AnalyticsEvents;
  contexts: Pick<AnalyticsContexts, "bindSource" | "readSource">;
  policy: AnalyticsPolicy;
  catalog: { getProduct(input: { id: string; revision: number }): { id: string; revision: number; price: { currency: string } } };
}

/** Stripe SDK objects belong to the source adapter; supplied SDK operations never select a global provider. */
export interface StripeCommerceProjection {
  projectStripeCheckoutStart(input: { session: Stripe.Checkout.Session; purchase: Purchase }): Promise<void>;
  projectStripeInvoice(input: { invoice: Stripe.Invoice; lines: readonly Stripe.InvoiceLineItem[]; complete: boolean; purchase: Purchase; paid: boolean; stripe: StripeAnalyticsProvider }): Promise<void>;
  projectStripeCheckout(input: { session: Stripe.Checkout.Session; lines: readonly Stripe.LineItem[]; complete: boolean; purchase: Purchase; paid: boolean; stripe: StripeAnalyticsProvider }): Promise<void>;
  projectStripeRefunds(input: { charge: Stripe.Charge; originals: readonly { purchaseId: string; fact: PaymentFact }[]; stripe: StripeAnalyticsProvider }): Promise<void>;
  projectStripeSubscriptionEnd(input: { subscription: Stripe.Subscription; purchase: Purchase; eventId: string; occurredAt: number }): Promise<void>;
}

export interface StripeAnalyticsProvider {
  invoicePayments: Pick<Stripe["invoicePayments"], "list">;
  paymentIntents: Pick<Stripe["paymentIntents"], "retrieve">;
  charges: Pick<Stripe["charges"], "retrieve">;
  refunds: Pick<Stripe["refunds"], "list">;
}

export interface CommerceRecoveryCursor {
  occurredAt: number;
  id: string;
}

export type CommerceRecoveryFact = BillingAnalyticsFact;
export type CommerceRecoveryCheckout = BillingAnalyticsCheckout;

/** Read-only committed native facts, ordered by original occurrence time then ID within the provider scope. */
export interface AnalyticsCommerceSources {
  listPaymentFacts(input: { now: number; limit: number; cursor: CommerceRecoveryCursor | null }): Promise<readonly CommerceRecoveryFact[]>;
  listCheckouts(input: { now: number; limit: number; cursor: CommerceRecoveryCursor | null }): Promise<readonly CommerceRecoveryCheckout[]>;
  readOriginals(input: { purchaseId: string; coverageKey: string; limit: number }): Promise<readonly { purchaseId: string; fact: PaymentFact }[]>;
}

export interface CommerceRecoveryCursors {
  get(key: string): Promise<string | null>;
  put(input: { key: string; value: string; ttlSeconds: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface CommerceRecoveryProvider extends StripeAnalyticsProvider {
  accounts: Pick<Stripe["accounts"], "retrieve">;
  checkout: { sessions: Pick<Stripe["checkout"]["sessions"], "retrieve" | "listLineItems"> };
  invoices: Pick<Stripe["invoices"], "retrieve" | "listLineItems">;
  subscriptions: Pick<Stripe["subscriptions"], "retrieve">;
}

export interface CommerceAnalyticsRecovery {
  recover(input: { now: Date; limit: number }): Promise<number>;
}

export interface CommerceAnalyticsRecoveryDependencies {
  enabled(): boolean;
  sources: AnalyticsCommerceSources;
  contexts: Pick<AnalyticsContexts, "readSource">;
  cursors: CommerceRecoveryCursors;
  provider(): Promise<CommerceRecoveryProvider>;
  projection: StripeCommerceProjection;
}
