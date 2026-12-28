import { createTestBillingRuntime } from "./billing-runtime";
/** @aiPurpose Enter unknown Checkout through a real native submission whose injected provider loses its reply. */
import type Stripe from "stripe";
import { and, eq } from "drizzle-orm";
import { billingPurchaseTable as purchases } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { startCheckout } from "@xsaas/saas-server/modules/billing/commerce/service.ts";
import type { Purchase } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { CheckoutRecoveryProvider, CheckoutRecoveryRuntime } from "@xsaas/saas-server/modules/billing/commerce/recovery/contracts.ts";
import { toBillingPurchase as toPurchase } from "@xsaas/saas-server/modules/billing/repository/purchase.ts";
import { createCheckoutLinkFixture } from "./checkout-link-recovery";
import { stripeCheckoutSession, stripeInvoice } from "./stripe-money";
import { stripeCheckoutDiscount } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";

export async function createUnknownCheckoutFixture({ database, discounted = true, loseReply = true }: {
  database: D1Database; discounted?: boolean; loseReply?: boolean;
}) {
  const f = await createCheckoutLinkFixture({ database, discounted });
  const sessions: Stripe.Checkout.Session[] = [];
  const calls: string[] = [];
  const lists: Parameters<CheckoutRecoveryProvider["listSessions"]>[0][] = [];
  let lines: Stripe.LineItem[] = [];
  let createCalls = 0;
  const recoveryProvider: CheckoutRecoveryProvider = {
    scope: f.context.scope,
    async retrieveSession({ sessionId }) {
      calls.push("retrieveSession");
      const session = sessions.find((value) => value.id === sessionId);
      if (!session) {
        throw new Error("fixture_session_missing");
      }
      return session;
    },
    async listSessions(input) {
      calls.push("listSessions");
      lists.push(input);
      return {
        data: sessions.filter((value) => input.customerId ? value.customer === input.customerId
          : input.subscriptionId ? value.subscription === input.subscriptionId : value.payment_intent === input.paymentIntentId), has_more: false
      };
    },
    async listLines() {
      calls.push("listLines");
      return { data: lines, has_more: false };
    },
    async retrieveInvoice() {
      calls.push("retrieveInvoice");
      return stripeInvoice({
        id: "in_original", customer: f.context.customerId,
        parent: { type: "subscription_details", quote_details: null, subscription_details: { subscription: "sub_original", metadata: {} } }
      });
    },
    async listInvoiceLines() {
      if (!row) {
        throw new Error("fixture_original_purchase_missing");
      }
      calls.push("listInvoiceLines");
      return { data: [checkoutOriginalInvoiceLine({ purchase: toPurchase(row) })], has_more: false };
    },
  };
  const runtime: CheckoutRecoveryRuntime = createTestBillingRuntime({
    ...f.runtime, recoveryProvider, provider: {
      scope: f.context.scope,
      async createCheckout({ purchase }) {
        createCalls += 1;
        lines = [checkoutOriginalLine(purchase)];
        if (sessions.length === 0) {
          const discount = stripeCheckoutDiscount(purchase.discountSnapshot);
          sessions.push(stripeCheckoutSession({
            id: f.checkout.sessionId, mode: purchase.binding.verifiedPrice.interval ? "subscription" : "payment",
            status: "open", payment_status: "unpaid", url: f.checkout.url, customer: purchase.customerId,
            subscription: null, invoice: null, payment_intent: null, client_reference_id: purchase.id,
            integration_identifier: `billing_${purchase.id}`, ui_mode: "hosted_page", success_url: f.input.returnUrl, cancel_url: f.input.returnUrl,
            currency: purchase.binding.verifiedPrice.currency, created: Math.floor(purchase.createdAt / 1000),
            expires_at: Math.floor((purchase.discountSnapshot?.createBefore ?? purchase.createdAt + 86_400_000) / 1000),
            discounts: discount ? [{
              coupon: "coupon" in discount ? discount.coupon : null,
              promotion_code: "promotion_code" in discount ? discount.promotion_code : null
            }] : []
          }));
        }
        if (loseReply) {
          throw new Error("synthetic_lost_provider_reply");
        }
        return { ...f.checkout, subscriptionId: null, subscriptionItemId: null };
      }
    }
  });
  try {
    await startCheckout({ ...f.input, runtime: createTestBillingRuntime(runtime) });
    if (loseReply) {
      throw new Error("fixture_expected_lost_reply");
    }
  } catch (error) {
    if (!loseReply || !(error instanceof Error) || error.message !== "synthetic_lost_provider_reply") {
      throw error;
    }
  }
  const row = await f.db.select().from(purchases).where(and(eq(purchases.scopeKey, f.admission.scopeKey), eq(purchases.requestKey, f.input.requestKey))).get();
  if (!row) {
    throw new Error("fixture_original_purchase_missing");
  }
  return {
    ...f, runtime, row, sessions, lists, calls, lines, recoveryProvider, createCalls: () => createCalls,
    staffId: `staff_${crypto.randomUUID()}`,
    lookup: { target: f.input.target, purchaseId: row.id },
    command: { target: f.input.target, purchaseId: row.id, sessionId: f.checkout.sessionId, requestKey: "staff-original-key", reason: "Recover original Checkout" }
  };
}

export function checkoutOriginalLine(purchase: Purchase): Stripe.LineItem {
  const expected = purchase.binding.verifiedPrice;
  const price: Stripe.Price = {
    id: purchase.binding.priceId, object: "price", active: false, billing_scheme: "per_unit", created: 1,
    currency: expected.currency, custom_unit_amount: null, livemode: purchase.binding.mode === "live", lookup_key: null,
    metadata: {}, nickname: null, product: purchase.binding.productId,
    recurring: expected.interval ? { interval: expected.interval, interval_count: 1, meter: null, trial_period_days: null, usage_type: "licensed" } : null,
    tax_behavior: "unspecified", tiers_mode: null, transform_quantity: null, type: expected.interval ? "recurring" : "one_time",
    unit_amount: expected.amountMinor, unit_amount_decimal: null
  };
  return {
    id: "li_original", object: "item", adjustable_quantity: null, amount_discount: 0, amount_tax: 0,
    amount_subtotal: expected.amountMinor * purchase.quantity, amount_total: expected.amountMinor * purchase.quantity,
    currency: expected.currency, description: null, metadata: null, price, quantity: purchase.quantity
  };
}

export function checkoutOriginalInvoiceLine({ purchase }: { purchase: Purchase }): Stripe.InvoiceLineItem {
  return {
    id: "il_original", object: "line_item", amount: purchase.binding.verifiedPrice.amountMinor * purchase.quantity,
    currency: purchase.binding.verifiedPrice.currency, description: null, discount_amounts: [], discountable: true, discounts: [],
    invoice: "in_original", livemode: purchase.binding.mode === "live", metadata: {},
    parent: {
      type: "subscription_item_details", invoice_item_details: null,
      subscription_item_details: { invoice_item: null, proration: false, proration_details: { credited_items: null }, subscription: "sub_original", subscription_item: "si_original" }
    },
    period: { start: 1_800_000_000, end: 1_831_536_000 }, pretax_credit_amounts: [],
    pricing: { type: "price_details", price_details: { price: purchase.binding.priceId, product: purchase.binding.productId }, unit_amount_decimal: null },
    quantity: purchase.quantity, quantity_decimal: null, subscription: "sub_original", subtotal: purchase.binding.verifiedPrice.amountMinor * purchase.quantity, taxes: []
  };
}
