import type { PurchaseSnapshot } from "../../model/index";
/** @aiPurpose Verified Stripe ownership and price identity resolution before durable monetary intake. */
import "server-only";
import type Stripe from "stripe";
import { type CommerceRuntime } from "../runtime";
import type { ProviderScope } from "../contracts";
import { toPurchase } from "../purchase";
import { canonicalPaymentId, normalizeCheckoutPayment, normalizeInvoicePayment, providerId, type PaymentOwner } from "./normalize";
import { PROVIDER_PAGE_SIZE, readCheckoutCash, readInvoiceCash, readProviderPages } from "./provider";
import { createTrustedPaymentReader, persistPaymentSnapshot } from "./reader";

const MAX_PAYMENT_PRICE_IDENTITIES = 20;

interface ReaderContext {
  stripe: Stripe;
  scope: ProviderScope;
  runtime: CommerceRuntime;
  eventId: string;
  eventCreatedAt: number;
}

interface InvoiceOwner extends PaymentOwner {
  checkoutSessions?: { data: Stripe.Checkout.Session[]; complete: boolean };
}

/** @aiPurpose Persist a scoped invoice snapshot. @aiUsage Returns false without durable ownership; unsettledState binds a signed nonpaid attempt. */
export async function recordStripeInvoice(input: ReaderContext & {
  invoice: Stripe.Invoice; session?: Stripe.Checkout.Session; unsettledState?: Parameters<typeof normalizeInvoicePayment>[0]["unsettledState"];
}): Promise<boolean> {
  const { stripe, invoice } = input;
  if (invoice.livemode !== (input.scope.mode === "live")) {
    throw new Error("invoice_provider_mode_mismatch");
  }
  const lines = await readProviderPages({ fetchPage: (cursor) => stripe.invoices.listLineItems(invoice.id, { limit: PROVIDER_PAGE_SIZE,
    expand: ["data.discounts", "data.discount_amounts.discount"], ...(cursor ? { starting_after: cursor } : {}) }) });
  const owner = await resolveInvoiceOwner(input);
  if (!owner) {
    return false;
  }
  await resolvePaymentProducts({ ...input, owner, lines: lines.data.map((line) => ({ productId: line.pricing?.price_details?.product ?? null,
    priceId: providerId(line.pricing?.price_details?.price), quantity: line.quantity })), currency: invoice.currency });
  const cash = await readInvoiceCash({ stripe, invoice });
  const checkoutSessionId = await invoiceCheckoutSessionId({ ...input, owner });
  const snapshot = normalizeInvoicePayment({ ...input, owner, lines: lines.data, complete: lines.complete,
    observedAt: input.runtime.now, cash, checkoutSessionId });
  await persistPaymentSnapshot({ snapshot, runtime: input.runtime });
  return true;
}

/** @aiPurpose Persist a scoped Checkout snapshot. @aiUsage Historical paid time remains unknown without an earlier signed receipt. */
export async function recordStripeCheckout(input: ReaderContext & { session: Stripe.Checkout.Session; signedPaidAt?: number; failed?: boolean }): Promise<boolean> {
  const { session, stripe } = input;
  if (session.livemode !== (input.scope.mode === "live")) {
    throw new Error("checkout_provider_mode_mismatch");
  }
  if (session.mode === "subscription" || session.invoice) {
    const invoiceId = providerId(session.invoice);
    if (invoiceId) {
      return recordStripeInvoice({ ...input, session, invoice: await stripe.invoices.retrieve(invoiceId, { expand: ["discounts"] }) });
    }
    return false;
  }
  const lines = await readProviderPages({ fetchPage: (cursor) => stripe.checkout.sessions.listLineItems(session.id, { limit: PROVIDER_PAGE_SIZE,
    expand: ["data.discounts.discount"], ...(cursor ? { starting_after: cursor } : {}) }) });
  const owner = await resolveCheckoutOwner({ ...input, session });
  if (!owner) {
    return false;
  }
  await resolvePaymentProducts({ ...input, owner, lines: lines.data.map((line) => ({ productId: providerId(line.price?.product), priceId: line.price?.id ?? null,
    quantity: line.quantity })),
    currency: session.currency });
  const cash = await readCheckoutCash({ stripe, session });
  const intentId = providerId(session.payment_intent);
  const previous = input.signedPaidAt === undefined ? await createTrustedPaymentReader({ runtime: input.runtime }).getPayment({
    paymentId: canonicalPaymentId({ scope: input.scope, kind: intentId ? "payment_intent" : "checkout", id: intentId ?? session.id }),
  }) : null;
  const snapshot = normalizeCheckoutPayment({ ...input, owner, lines: lines.data, complete: lines.complete,
    observedAt: input.runtime.now, cash, paidAt: input.signedPaidAt ?? previous?.paidAt ?? null });
  await persistPaymentSnapshot({ snapshot, runtime: input.runtime });
  return true;
}

/** @aiPurpose Dispatch monetary webhook evidence. @aiUsage Call after signature, account and mode verification; catalog bindings are unnecessary. */
export async function recordMonetaryStripeEvent(input: { event: Stripe.Event; stripe: Stripe; scope: ProviderScope; runtime: CommerceRuntime }): Promise<void> {
  const { event, stripe } = input;
  const context = { ...input, eventId: event.id, eventCreatedAt: event.created * 1000 };
  const object = event.data.object;
  if (object.object === "invoice" && (event.type === "invoice.paid" || event.type === "invoice.payment_failed" || event.type === "invoice.payment_action_required")) {
    // A delayed failure observes current money without asserting that its signed attempt settled.
    const unsettledState = event.type === "invoice.paid" ? undefined : event.type === "invoice.payment_failed" ? "failed" : "pending";
    await recordStripeInvoice({ ...context, unsettledState, invoice: await stripe.invoices.retrieve(object.id, { expand: ["discounts"] }) });
  } else if (object.object === "checkout.session") {
    // A signed pending completion stays pending even if the live object has since been paid.
    const session = await stripe.checkout.sessions.retrieve(object.id);
    await recordStripeCheckout({ ...context, session: { ...session, payment_status: object.payment_status, status: object.status },
      failed: event.type === "checkout.session.async_payment_failed",
      ...(object.payment_status === "paid" ? { signedPaidAt: event.created * 1000 } : {}) });
  } else if (object.object === "charge" || object.object === "dispute" || object.object === "refund") {
    await recordMonetaryReversal({ ...context, object });
  }
}

async function invoiceCheckoutSessionId(input: ReaderContext & { invoice: Stripe.Invoice; owner: InvoiceOwner; session?: Stripe.Checkout.Session }): Promise<string | undefined> {
  const { invoice, owner } = input;
  const subscriptionId = providerId(invoice.parent?.subscription_details?.subscription);
  if (owner.source !== "native_checkout" || !owner.purchaseId || !subscriptionId) {
    return undefined;
  }
  const sessions = input.session ? { data: [input.session], complete: true }
    : owner.checkoutSessions ?? await readProviderPages({ fetchPage: (cursor) => input.stripe.checkout.sessions.list({ subscription: subscriptionId,
      limit: PROVIDER_PAGE_SIZE, ...(cursor ? { starting_after: cursor } : {}) }) });
  if (!sessions.complete) {
    return undefined;
  }
  const matches = sessions.data.filter((session) => session.livemode === (input.scope.mode === "live")
    && session.mode === "subscription" && session.client_reference_id === owner.purchaseId
    && providerId(session.customer) === providerId(invoice.customer) && providerId(session.subscription) === subscriptionId
    && providerId(session.invoice) === invoice.id);
  return matches.length === 1 ? matches[0].id : undefined;
}

async function resolveInvoiceOwner(input: ReaderContext & { invoice: Stripe.Invoice; session?: Stripe.Checkout.Session }): Promise<InvoiceOwner | null> {
  const subscriptionId = providerId(input.invoice.parent?.subscription_details?.subscription);
  const customerId = providerId(input.invoice.customer);
  if (!customerId) {
    return null;
  }
  const purchase = subscriptionId ? await input.runtime.repo.providerFacts.findPurchase({ scope: input.scope, subscriptionId }) : null;
  if (purchase) {
    if (purchase.customerId && purchase.customerId !== customerId) {
      throw new Error("payment_customer_mismatch");
    }
    return ownerFromPurchase({ purchase, runtime: input.runtime });
  }
  if (input.session) {
    const native = await resolveCheckoutOwner({ ...input, session: input.session });
    if (native) {
      return native;
    }
  }
  return discoverInvoiceOwner({ ...input, subscriptionId, customerId });
}

async function discoverInvoiceOwner(input: ReaderContext & { subscriptionId: string | null; customerId: string }): Promise<InvoiceOwner | null> {
  const { subscriptionId } = input;
  if (subscriptionId) {
    const sessions = await readProviderPages({ fetchPage: (cursor) => input.stripe.checkout.sessions.list({ subscription: subscriptionId,
      limit: PROVIDER_PAGE_SIZE, ...(cursor ? { starting_after: cursor } : {}) }) });
    for (const session of sessions.data) {
      const owner = await resolveCheckoutOwner({ ...input, session });
      if (owner?.source === "native_checkout") {
        return { ...owner, checkoutSessions: sessions };
      }
    }
    if (!sessions.complete) {
      throw new Error("invoice_owner_pagination_incomplete");
    }
  }
  return legacyInvoiceOwner(input);
}

async function legacyInvoiceOwner(input: ReaderContext & { subscriptionId: string | null; customerId: string }): Promise<InvoiceOwner | null> {
  const { subscriptionId, customerId } = input;
  const team = await input.runtime.repo.providerFacts.findOwnerTeam({ customerId });
  if (!team) {
    return null;
  }
  const admissions = subscriptionId ? await input.runtime.repo.providerFacts.listAdmissions({ providerObjectId: subscriptionId }) : [];
  const admission = admissions.length === 1 ? admissions[0] : null;
  const checkout = admission?.checkoutContext;
  const discountSnapshot = checkout?.scope.accountId === input.scope.accountId && checkout.scope.mode === input.scope.mode
    && checkout.customerId === customerId && checkout.target.workspaceId === team.id ? admission?.snapshot ?? null : null;
  return { source: "legacy_subscription", target: { workspaceId: team.id }, buyerId: team.personalOwnerId, purchaseId: null,
    productRefs: [], discountSnapshot };
}

async function resolveCheckoutOwner(input: ReaderContext & { session: Stripe.Checkout.Session }): Promise<PaymentOwner | null> {
  const { session } = input;
  const purchase = await input.runtime.repo.providerFacts.findPurchase({ scope: input.scope, sessionId: session.id, purchaseId: session.client_reference_id ?? undefined });
  if (!purchase) {
    return null;
  }
  if ((purchase.checkoutSessionId && purchase.checkoutSessionId !== session.id)
    || (purchase.customerId && purchase.customerId !== providerId(session.customer))
    || (purchase.subscriptionId && purchase.subscriptionId !== providerId(session.subscription))) {
    throw new Error("payment_checkout_owner_mismatch");
  }
  return ownerFromPurchase({ purchase, runtime: input.runtime });
}

async function ownerFromPurchase({ purchase, runtime }: { purchase: PurchaseSnapshot; runtime: CommerceRuntime }): Promise<PaymentOwner> {
  const target = toPurchase(purchase).target;
  const team = await runtime.repo.providerFacts.findOwnerTeam({ workspaceId: target.workspaceId });
  return { source: "native_checkout", purchaseId: purchase.id, target, buyerId: team?.personalOwnerId ?? null,
    productRefs: [{ id: purchase.productRef.id, revision: purchase.productRef.revision }], discountSnapshot: purchase.discountSnapshot,
    nativeLine: { productId: purchase.binding.productId, priceId: purchase.binding.priceId, quantity: purchase.quantity } };
}

async function resolvePaymentProducts({ stripe, scope, owner, lines, currency, runtime }: {
  stripe: Stripe; owner: PaymentOwner; lines: { productId: string | null; priceId: string | null; quantity: number | null }[];
  scope: ProviderScope; currency: string | null; runtime: CommerceRuntime;
}): Promise<void> {
  const context = runtime;
  owner.reviewReasons ??= [];
  if (owner.source === "native_checkout") {
    const expected = owner.nativeLine;
    if (!expected || lines.length !== 1 || lines.some((line) => line.priceId !== expected.priceId
      || line.productId !== expected.productId || line.quantity !== expected.quantity)) {
      owner.reviewReasons.push("native_product_allocation_unproven");
    }
    return;
  }
  await resolveLegacyPaymentProducts({ stripe, scope, owner, lines, currency, runtime: context });
}

async function resolveLegacyPaymentProducts({ stripe, scope, owner, lines, currency, runtime: context }: {
  stripe: Stripe; owner: PaymentOwner; lines: { productId: string | null; priceId: string | null; quantity: number | null }[];
  scope: ProviderScope; currency: string | null; runtime: CommerceRuntime;
}): Promise<void> {
  const reviewReasons = owner.reviewReasons ??= [];
  const priceIds = [...new Set(lines.flatMap((line) => line.priceId ? [line.priceId] : []))];
  if (priceIds.length > MAX_PAYMENT_PRICE_IDENTITIES || lines.some((line) => !line.priceId || !line.productId)) {
    reviewReasons.push("legacy_product_mapping_limit");
    return;
  }
  for (const priceId of priceIds) {
    const price = await stripe.prices.retrieve(priceId);
    const interval = price.recurring?.interval;
    const product = (interval === "month" || interval === "year") && price.recurring?.interval_count === 1
      ? context.resolveLegacyProduct({ priceId, interval: interval === "month" ? "month" : "year" }) : null;
    if (!product || price.currency !== currency || price.livemode !== (scope.mode === "live")
      || lines.some((line) => line.priceId === priceId && line.productId !== providerId(price.product))) {
      reviewReasons.push("legacy_product_mapping_unknown");
    } else {
      owner.productRefs.push({ id: product.id, revision: product.revision });
    }
  }
}

async function recordMonetaryReversal(input: ReaderContext & { object: Stripe.Charge | Stripe.Dispute | Stripe.Refund }): Promise<void> {
  const { object, stripe, ...context } = input;
  const record = { ...context, stripe };
  const intentId = providerId(object.payment_intent);
  if (!intentId) {
    return;
  }
  const payments = await readProviderPages({ fetchPage: (cursor) => stripe.invoicePayments.list({ payment: { type: "payment_intent", payment_intent: intentId },
    limit: PROVIDER_PAGE_SIZE, ...(cursor ? { starting_after: cursor } : {}) }) });
  if (!payments.complete) {
    throw new Error("reversal_invoice_links_incomplete");
  }
  for (const invoiceId of new Set(payments.data.map((payment) => providerId(payment.invoice)).filter((id): id is string => id !== null))) {
    await recordStripeInvoice({ ...record, invoice: await stripe.invoices.retrieve(invoiceId, { expand: ["discounts"] }) });
  }
  const sessions = await readProviderPages({ fetchPage: (cursor) => stripe.checkout.sessions.list({ payment_intent: intentId,
    limit: PROVIDER_PAGE_SIZE, ...(cursor ? { starting_after: cursor } : {}) }) });
  if (!sessions.complete) {
    throw new Error("reversal_checkout_links_incomplete");
  }
  for (const session of sessions.data) {
    // Invoice-backed sessions already share the invoice payment identity above.
    if (!session.invoice && session.mode === "payment") {
      await recordStripeCheckout({ ...record, session });
    }
  }
}
