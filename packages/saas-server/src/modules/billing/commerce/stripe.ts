import type { PurchaseSnapshot } from "../model/index";
/** @aiPurpose Scoped Stripe checkout, monetary intake and native fulfillment dispatch with retained analytics hooks. */
import "server-only";
import type Stripe from "stripe";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { CheckoutProvider, PaymentFact, ProviderScope, ProviderScopeConfiguration } from "./contracts";
import { type StripeCommerceRuntime } from "./runtime";
import { processPaymentFact } from "./payments";
import stripeEvents from "@xsaas/saas-server/modules/billing/policy/stripe-webhook-events.json";
import { stripeScope } from "./scope";
import { linkOriginalCheckout, readCheckoutAdmission, originalCheckoutReturnUrl } from "./links";
import { proveOriginalCheckout, type CheckoutSessionEvidence } from "./recovery/policy";
import { ANALYTICS_LIMITS } from "@xsaas/saas-server/modules/analytics/contracts.ts";
import { toPurchase } from "./purchase";
import { recordMonetaryStripeEvent } from "./facts/stripe-reader";
import { readProviderPages } from "./facts/provider";
import { assertInvoiceLineage, requireOriginalInvoiceId } from "./invoice-lineage";
import { CHECKOUT_PROVIDER_RETRY_HORIZON_MS, stripeCheckoutDiscount } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";

const STRIPE_COMMERCE_EVENTS = new Set(stripeEvents.commerce);
const MAX_REVERSAL_FACTS = 1000;

export async function createStripeCheckoutProvider({ stripe, config }: { stripe: Stripe; config: ProviderScopeConfiguration }): Promise<CheckoutProvider> {
  const scope = await stripeScope({ stripe, config });
  return {
    scope,
    async createCheckout({ purchase, returnUrl, idempotencyKey }) {
      if (Date.now() - purchase.createdAt >= CHECKOUT_PROVIDER_RETRY_HORIZON_MS) {
        throw new ActionError("billing_provider_unavailable", "checkout_requires_reconciliation");
      }
      if (purchase.binding.accountId !== scope.accountId || purchase.binding.mode !== scope.mode) {
        throw new ActionError("billing_binding_conflict", "provider_scope_changed");
      }
      const recurring = Boolean(purchase.binding.verifiedPrice.interval);
      const discount = purchase.discountSnapshot;
      const providerDiscount = stripeCheckoutDiscount(discount);
      if (discount && (discount.accountId !== scope.accountId || discount.mode !== scope.mode
        || discount.priceId !== purchase.binding.priceId || discount.productId !== purchase.binding.productId
        || discount.quantity !== purchase.quantity)) {
        throw new ActionError("billing_binding_conflict", "checkout_discount_scope_mismatch");
      }
      const session = await stripe.checkout.sessions.create({
        mode: recurring ? "subscription" : "payment",
        ui_mode: "hosted_page", success_url: returnUrl, cancel_url: returnUrl,
        line_items: [{ price: purchase.binding.priceId, quantity: purchase.quantity }],
        ...(!recurring && !purchase.customerId ? { customer_creation: "always" as const } : {}),
        ...(purchase.customerId ? { customer: purchase.customerId } : {}),
        ...(discount && providerDiscount ? { discounts: [providerDiscount],
          expires_at: Math.floor(discount.createBefore / 1000) } : {}),
        client_reference_id: purchase.id,
        integration_identifier: `billing_${purchase.id}`,
      }, { idempotencyKey });
      if (!session.url) {
        throw new ActionError("billing_provider_unavailable", "checkout_url_missing");
      }
      return { sessionId: session.id, url: session.url, customerId: objectId(session.customer), subscriptionId: objectId(session.subscription), subscriptionItemId: null };
    },
  };
}

// Called only after the route has verified the Stripe signature.
export async function handleCommerceStripeEvent({ event, runtime, stripe, scope }: { event: Stripe.Event; runtime: StripeCommerceRuntime; stripe: Stripe; scope: ProviderScope }): Promise<void> {
  if (!STRIPE_COMMERCE_EVENTS.has(event.type)) {
    return;
  }
  const context = runtime;
  if (event.livemode !== (scope.mode === "live") || (event.account && event.account !== scope.accountId)) {
    throw new ActionError("billing_provider_object_mismatch", "webhook_scope_mismatch");
  }
  await recordMonetaryStripeEvent({ event, stripe, scope, runtime });
  if (context.bindings.length === 0) {
    return;
  }
  const object = event.data.object;
  if (object.object === "checkout.session") {
    await checkoutFacts({ sessionId: object.id, event, scope, stripe, runtime });
    return;
  }

  if (object.object === "invoice" && event.type === "invoice.paid") {
    await handlePaidInvoice({ invoiceId: object.id, event, scope, stripe, runtime });
    return;
  }
  if ((object.object === "charge" && event.type === "charge.refunded")
    || (object.object === "dispute" && event.type === "charge.dispute.created")) {
    await reverseStripePayment({ object, event, scope, stripe, runtime });
    return;
  }

  if (object.object === "subscription" && event.type === "customer.subscription.deleted") {
    await handleCanceledSubscription({ subscription: object, event, scope, runtime });
  }
}

async function handlePaidInvoice({ invoiceId, event, scope, stripe, runtime }: { invoiceId: string; event: Stripe.Event; scope: ProviderScope; stripe: Stripe; runtime: StripeCommerceRuntime }) {
  const invoice = await stripe.invoices.retrieve(invoiceId);
  const subscriptionId = objectId(invoice.parent?.subscription_details?.subscription);
  if (!subscriptionId) {
    return;
  }
  const sessions = await readProviderPages({ fetchPage: (cursor) => stripe.checkout.sessions.list({ subscription: subscriptionId, limit: 100,
    ...(cursor ? { starting_after: cursor } : {}) }) });
  for (const session of sessions.data) {
    const local = await findOwnedCheckout({ session, scope, runtime });
    if (local) {
      await invoiceFacts({ invoice, session, local, paid: true, event, scope, stripe, runtime });
      return;
    }
  }
  if (!sessions.complete) {
    throw new ActionError("billing_provider_unavailable", "subscription_checkout_links_incomplete");
  }
}

async function handleCanceledSubscription({ subscription, event, scope, runtime }: { subscription: Stripe.Subscription; event: Stripe.Event; scope: ProviderScope; runtime: StripeCommerceRuntime }) {
  const local = await runtime.repo.providerFacts.findPurchase({ scope, subscriptionId: subscription.id });
  if (!local) {
    return;
  }
  const paid = (await runtime.repo.providerFacts.listPaidFacts({ purchaseId: local.id }))[0];
  if (paid) {
    await processPaymentFact({ fact: { ...paid.fact, eventId: event.id, objectId: subscription.id, status: "canceled", occurredAt: event.created * 1000,
      coverageEnd: subscription.ended_at ? subscription.ended_at * 1000 : event.created * 1000 }, runtime });
  }
  await runtime.projection.projectStripeSubscriptionEnd({ subscription, purchase: toPurchase(local), eventId: event.id, occurredAt: event.created * 1000 });
}

async function invoiceFacts({ invoice, session, local, paid, event, scope, stripe, runtime }: {
  invoice: Stripe.Invoice; session: Stripe.Checkout.Session; local: PurchaseSnapshot; paid: boolean; event: Stripe.Event; scope: ProviderScope; stripe: Stripe; runtime: StripeCommerceRuntime;
}) {
  const customerId = objectId(invoice.customer);
  const subscriptionId = objectId(invoice.parent?.subscription_details?.subscription);
  if (!customerId || !subscriptionId) {
    throw new ActionError("billing_provider_object_mismatch", "invoice_links_missing");
  }
  const originalId = requireOriginalInvoiceId(session);
  const initial = originalId !== invoice.id ? await stripe.invoices.retrieve(originalId) : invoice;
  assertInvoiceLineage({ session, invoice, original: initial });
  const originalLines = await readProviderPages({ fetchPage: (cursor) => stripe.invoices.listLineItems(initial.id, { limit: 100,
    ...(cursor ? { starting_after: cursor } : {}) }) });
  const original = originalLines.data.find((line) => line.pricing?.price_details?.price === local.binding.priceId && !line.parent?.subscription_item_details?.proration);
  if (!original) {
    throw new ActionError("billing_provider_object_mismatch", "original_invoice_line_missing");
  }
  const sessionLines = await readProviderPages({ fetchPage: (cursor) => stripe.checkout.sessions.listLineItems(session.id, { limit: 100,
    ...(cursor ? { starting_after: cursor } : {}) }) });
  await linkCheckout({ session, local, evidence: { lines: sessionLines,
    invoice: { value: initial, lines: originalLines.data, complete: originalLines.complete } }, scope, priceId: local.binding.priceId, productId: local.binding.productId,
    quantity: original.quantity ?? 0, subscriptionItemId: original.parent?.subscription_item_details?.subscription_item, runtime });
  // The first invoice establishes the original anniversary; renewals never read current terms.
  const analyticsLines: Stripe.InvoiceLineItem[] = [];
  const currentLines = await readProviderPages({ fetchPage: (cursor) => stripe.invoices.listLineItems(invoice.id, { limit: 100,
    ...(cursor ? { starting_after: cursor } : {}) }) });
  if (!currentLines.complete || !originalLines.complete) {
    throw new ActionError("billing_provider_unavailable", "invoice_lines_incomplete");
  }
  for (const line of currentLines.data) {
    if (analyticsLines.length <= ANALYTICS_LIMITS.items) {
      analyticsLines.push(line);
    }
    await processInvoiceLine({ line, invoice, session, local, paid, event, scope, runtime,
      customerId, subscriptionId, anchor: original.period.start * 1000 });
  }
  await runtime.projection.projectStripeInvoice({ invoice, lines: analyticsLines, complete: analyticsLines.length <= ANALYTICS_LIMITS.items,
    purchase: toPurchase(local), paid, stripe });
}

async function findOwnedCheckout({ session, scope, runtime }: { session: Stripe.Checkout.Session; scope: ProviderScope; runtime: StripeCommerceRuntime }) {
  return runtime.repo.providerFacts.findPurchase({ scope, sessionId: session.id, purchaseId: session.client_reference_id ?? undefined });
}

async function linkCheckout({ session, local, evidence, scope, priceId, productId, quantity, subscriptionItemId, runtime }: {
  session: Stripe.Checkout.Session; local: PurchaseSnapshot; evidence: Pick<CheckoutSessionEvidence, "lines" | "invoice">;
  scope: ProviderScope; priceId: string; productId: string; quantity: number; subscriptionItemId?: string; runtime: StripeCommerceRuntime;
}) {
  const customerId = objectId(session.customer);
  const subscriptionId = objectId(session.subscription);
  if (local.providerScope.provider !== scope.provider || local.providerScope.accountId !== scope.accountId || local.providerScope.mode !== scope.mode
    || local.binding.priceId !== priceId || local.binding.productId !== productId || local.quantity !== quantity
    || !customerId || (local.customerId !== null && local.customerId !== customerId)
    || (local.subscriptionId !== null && local.subscriptionId !== subscriptionId)
    || (local.subscriptionItemId !== null && subscriptionItemId !== undefined && local.subscriptionItemId !== subscriptionItemId)) {
    throw new ActionError("billing_provider_object_mismatch", "checkout_link_mismatch");
  }
  const admission = await readCheckoutAdmission({ runtime, purchase: local });
  const proof = proveOriginalCheckout({ ...evidence, purchase: toPurchase(local), returnUrl: originalCheckoutReturnUrl(local), session });
  if (!proof.link) {
    throw new ActionError(proof.observation.identity === "mismatch" ? "billing_provider_object_mismatch" : "billing_provider_unavailable", "checkout_identity_unconfirmed");
  }
  return linkOriginalCheckout({ purchase: local, admission, link: proof.link, runtime });
}

function objectId(value: string | { id: string } | null | undefined): string | null {
  return typeof value === "string" ? value : value?.id ?? null;
}

async function reverseStripePayment({ object, event, scope, stripe, runtime }: { object: Stripe.Charge | Stripe.Dispute; event: Stripe.Event; scope: ProviderScope; stripe: Stripe; runtime: StripeCommerceRuntime }) {
  const intentId = objectId(object.payment_intent);
  if (!intentId) {
    throw new ActionError("billing_provider_object_mismatch", "reversal_payment_missing");
  }
  const invoicePayments = await readProviderPages({ fetchPage: (cursor) => stripe.invoicePayments.list({
    payment: { type: "payment_intent", payment_intent: intentId }, limit: 100, ...(cursor ? { starting_after: cursor } : {}) }) });
  if (!invoicePayments.complete) {
    throw new ActionError("billing_provider_unavailable", "reversal_invoice_links_incomplete");
  }
  const invoiceIds = [...new Set(invoicePayments.data.flatMap((payment) => objectId(payment.invoice) ? [objectId(payment.invoice)!] : []))];
  const rows = await runtime.repo.providerFacts.listReversalFacts({ scope, paymentIntentId: intentId, invoiceIds, limit: MAX_REVERSAL_FACTS + 1 });
  if (rows.length > MAX_REVERSAL_FACTS) {
    throw new ActionError("billing_provider_unavailable", "reversal_fact_limit");
  }
  if (rows.length === 0) {
    if (await ownsReversedPayment({ invoiceIds, intentId, scope, stripe, runtime })) {
      // Owned reversals that precede the paid webhook must be retried, preserving payment identity.
      throw new ActionError("billing_purchase_not_found", "original_paid_fact_missing");
    }
    return;
  }
  const charge = await stripe.charges.retrieve(object.object === "charge" ? object.id : objectId(object.charge)!);
  const amountMinor = object.object === "charge" ? charge.amount_refunded : object.amount;
  const unique = new Map(rows.map((row) => [JSON.stringify([row.purchaseId, row.fact.coverageKey]), row]));
  const invoices = new Map<string, Stripe.Invoice>();
  for (const invoiceId of new Set(rows.flatMap((row) => row.fact.invoiceId ? [row.fact.invoiceId] : []))) {
    invoices.set(invoiceId, await stripe.invoices.retrieve(invoiceId));
  }
  for (const paid of unique.values()) {
    const requiresReview = reversalRequiresReview({ fact: paid.fact, charge, amountMinor, invoiceIds, invoices, payments: invoicePayments.data });
    await processPaymentFact({ fact: { ...paid.fact, eventId: event.id, objectId: `${object.id}:${paid.fact.objectId}`,
      status: object.object === "dispute" ? "disputed" : "refunded", occurredAt: event.created * 1000,
      chargeId: charge.id, paymentIntentId: intentId, reversal: { amountMinor, totalMinor: charge.amount_captured, requiresReview } }, runtime });
  }
  if (object.object === "charge") {
    await runtime.projection.projectStripeRefunds({ charge, originals: rows, stripe });
  }
}

async function ownsReversedPayment({ invoiceIds, intentId, scope, stripe, runtime }: { invoiceIds: string[]; intentId: string; scope: ProviderScope; stripe: Stripe; runtime: StripeCommerceRuntime }): Promise<boolean> {
  for (const invoiceId of invoiceIds) {
    const invoice = await stripe.invoices.retrieve(invoiceId);
    const subscriptionId = objectId(invoice.parent?.subscription_details?.subscription);
    const owned = subscriptionId ? await runtime.repo.providerFacts.findPurchase({ scope, subscriptionId }) : null;
    if (owned) {
      return true;
    }
  }
  const sessions = await readProviderPages({ fetchPage: (cursor) => stripe.checkout.sessions.list({ payment_intent: intentId, limit: 100,
    ...(cursor ? { starting_after: cursor } : {}) }) });
  for (const session of sessions.data) {
    if (await findOwnedCheckout({ session, scope, runtime })) {
      return true;
    }
  }
  if (!sessions.complete) {
    throw new ActionError("billing_provider_unavailable", "reversal_checkout_links_incomplete");
  }
  return false;
}

async function checkoutFacts({ sessionId, event, scope, stripe, runtime }: { sessionId: string; event: Stripe.Event; scope: ProviderScope; stripe: Stripe; runtime: StripeCommerceRuntime }) {
  // Re-fetch this checkout's own links; no subscription snapshot supplies invoice terms.
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  const snapshot = event.data.object;
  if (snapshot.object !== "checkout.session") {
    throw new ActionError("billing_provider_object_mismatch", "checkout_event_expected");
  }
  // Payment status comes from the signed event so retries cannot rewrite an earlier unpaid receipt.
  const paid = snapshot.payment_status === "paid" || (snapshot.status === "complete"
    && snapshot.payment_status === "no_payment_required" && snapshot.amount_total === 0 && session.amount_total === 0);
  const local = await findOwnedCheckout({ session, scope, runtime });
  if (!local) {
    if (session.client_reference_id?.startsWith("bp_")) {
      throw new ActionError("billing_purchase_not_found", "owned_checkout_missing");
    }
    return;
  }
  if (session.mode === "subscription") {
    await invoiceFacts({ invoice: await stripe.invoices.retrieve(requireOriginalInvoiceId(session)), session, local, paid, event, scope, stripe, runtime });
    return;
  }
  const lines = await readProviderPages({ fetchPage: (cursor) => stripe.checkout.sessions.listLineItems(session.id, { limit: 100,
    ...(cursor ? { starting_after: cursor } : {}) }) });
  let analyticsPurchase: ReturnType<typeof toPurchase> | null = null;
  for (const line of lines.data) {
    const purchase = await checkoutLineFact({ line, session, local, evidence: { lines }, paid, event, scope, runtime });
    analyticsPurchase ??= purchase ?? null;
  }
  if (analyticsPurchase) {
    await runtime.projection.projectStripeCheckout({ session, lines: lines.data, complete: lines.complete, purchase: analyticsPurchase, paid, stripe });
  }
}

async function checkoutLineFact({ line, session, local, evidence, paid, event, scope, runtime }: {
  line: Stripe.LineItem; session: Stripe.Checkout.Session; local: PurchaseSnapshot; evidence: Pick<CheckoutSessionEvidence, "lines">;
  paid: boolean; event: Stripe.Event; scope: ProviderScope; runtime: StripeCommerceRuntime;
}) {
  if (!line.price) {
    return;
  }
  const productId = objectId(line.price.product);
  const customerId = objectId(session.customer);
  if (!productId || !customerId) {
    throw new ActionError("billing_provider_object_mismatch", "checkout_links_missing");
  }
  const linked = await linkCheckout({ session, local, evidence, scope, productId, priceId: line.price.id, quantity: line.quantity ?? 0, runtime });
  if (!linked) {
    return;
  }
  await processPaymentFact({ fact: { ...scope, eventId: event.id, objectId: line.id, checkoutSessionId: session.id,
    customerId, productId, priceId: line.price.id, quantity: line.quantity ?? 0,
    coverageKey: objectId(session.payment_intent) ?? session.id, paymentIntentId: objectId(session.payment_intent) ?? undefined, status: paid ? "paid" : "pending",
    coverageStart: session.created * 1000, coverageEnd: null, anchor: session.created * 1000, occurredAt: event.created * 1000 }, runtime });
  return toPurchase(linked);
}

async function processInvoiceLine({ line, invoice, session, local, paid, event, scope, runtime, customerId, subscriptionId, anchor }: {
  line: Stripe.InvoiceLineItem; invoice: Stripe.Invoice; session: Stripe.Checkout.Session; local: PurchaseSnapshot;
  paid: boolean; event: Stripe.Event; scope: ProviderScope; runtime: StripeCommerceRuntime;
  customerId: string; subscriptionId: string; anchor: number;
}): Promise<void> {
  const details = line.pricing?.price_details;
  const parent = line.parent?.subscription_item_details;
  if (!details || details.price !== local.binding.priceId || !parent || parent.proration || line.amount < 0) {
    return;
  }
  const fact: PaymentFact = { ...scope, eventId: event.id, objectId: line.id, checkoutSessionId: session.id, customerId,
    subscriptionId, subscriptionItemId: parent.subscription_item, invoiceId: invoice.id, productId: details.product, priceId: details.price,
    coverageKey: JSON.stringify([invoice.id, line.id]), quantity: line.quantity ?? 0, status: paid ? "paid" : "pending",
    coverageStart: line.period.start * 1000, coverageEnd: line.period.end * 1000, anchor, occurredAt: event.created * 1000 };
  await processPaymentFact({ fact, runtime });
}

function reversalRequiresReview({ fact, charge, amountMinor, invoiceIds, invoices, payments }: {
  fact: PaymentFact; charge: Stripe.Charge; amountMinor: number; invoiceIds: string[];
  invoices: Map<string, Stripe.Invoice>; payments: Stripe.InvoicePayment[];
}): boolean {
  const allocationProven = reversalAllocationProven({ fact, charge, invoiceIds, invoices, payments });
  return !allocationProven || !charge.paid || charge.status !== "succeeded" || objectId(charge.customer) !== fact.customerId
    || !Number.isSafeInteger(amountMinor) || !Number.isSafeInteger(charge.amount_captured)
    || charge.amount_captured <= 0 || amountMinor !== charge.amount_captured;
}

function reversalAllocationProven({ fact, charge, invoiceIds, invoices, payments }: {
  fact: PaymentFact; charge: Stripe.Charge; invoiceIds: string[];
  invoices: Map<string, Stripe.Invoice>; payments: Stripe.InvoicePayment[];
}): boolean {
  if (!fact.invoiceId) {
    return invoiceIds.length === 0;
  }
  const invoice = invoices.get(fact.invoiceId)!;
  const receipt = payments.filter((payment) => objectId(payment.invoice) === invoice.id && payment.status === "paid");
  return invoiceIds.length === 1 && receipt.length === 1 && receipt[0].amount_paid === charge.amount_captured
    && invoice.currency === charge.currency && objectId(invoice.customer) === fact.customerId
    && invoice.amount_paid === charge.amount_captured && invoice.total === charge.amount_captured;
}
