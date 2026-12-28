import { dirname, resolve } from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import {
  createStripeSandboxClient,
  readBrowserReceipt,
  readEventEvidence,
  verifyProviderBinding,
  verifyProviderPrice,
} from "./manifest.mjs";

async function main() {
  const expectedAccountId = process.env.PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT;
  const { receipt, evidence, listener } = await readAcceptanceEvidence({ expectedAccountId });
  const stripe = createStripeSandboxClient({ expectedAccountId, apiVersion: receipt.apiVersion });
  const scope = await verifyProviderBinding({ input: receipt, stripe, expectedAccountId });
  const session = await readCheckoutSession({ stripe, evidence });
  const paymentIntentId = evidence.paymentObservation?.paymentIntentId ?? null;
  const invoiceId = evidence.paymentObservation?.invoiceId ?? null;
  const { paymentIntent, invoice } = await readProviderPayment({ stripe, paymentIntentId, invoiceId });
  const { providerAmountMatch, nativeAmountMatch } = comparePaymentAmounts({ evidence, session, paymentIntent, invoice });
  const events = await readOriginalEvents({ stripe, evidence, scope, expectedAccountId, session, paymentIntentId, invoiceId });

  const subscription = evidence.subscription ? await verifySubscriptionClock({ stripe, evidence: evidence.subscription }) : null;
  const { listenerDelivery, checkoutPaidStateMatch, catalogPriceMatch, invoiceStateMatch, paymentIntentStateMatch }
    = selectPaymentState({ listener, evidence, session, invoice, paymentIntent });
  const reportPath = resolve(dirname(process.env.PROMOTION_STRIPE_SANDBOX_EVENT_EVIDENCE), "provider-events.verified.json");
  const report = {
    schemaVersion: 1,
    runId: evidence.runId,
    accountId: scope.accountId,
    mode: "test",
    apiVersion: evidence.apiVersion,
    purchaseId: evidence.purchaseId,
    checkoutSessionId: evidence.checkoutSessionId,
    product: evidence.product,
    originalEvents: events,
    listenerDelivery,
    localEvidence: evidence.localEvidence,
    paymentObservation: evidence.paymentObservation,
    providerAmountMatch,
    nativeAmountMatch,
    catalogPriceMatch,
    checkoutPaidStateMatch,
    invoiceStateMatch,
    paymentIntentStateMatch,
    subscription,
  };
  try {
    await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, {
      encoding: "utf8",
      mode: 0o600,
      flag: "wx",
    });
  } catch {
    fail({ code: "provider_event_report_write_failed" });
  }
  process.stdout.write(`Verified ${events.length} original Stripe test events for ${scope.accountId}.\n`);
  process.stdout.write(`Provider event evidence: ${reportPath}\n`);
  if (!providerAmountMatch || !nativeAmountMatch || !catalogPriceMatch || !checkoutPaidStateMatch || !invoiceStateMatch
    || !paymentIntentStateMatch || !listenerDelivery.verified) {
    process.stdout.write("Recorded provider, native, or forwarding evidence that needs review.\n");
    process.exitCode = 1;
  }
  if (evidence.paymentObservation.quoteComparison.matches === false) {
    process.stdout.write(`Recorded Stripe discount delta: ${evidence.paymentObservation.quoteComparison.deltaMinor} minor units.\n`);
  }
  if (subscription) {
    process.stdout.write(`Verified test clock ${subscription.testClockId}: first and renewal invoices are paid.\n`);
  }
}

function comparePaymentAmounts({ evidence, session, paymentIntent, invoice }) {
  const actualCashPaidMinor = paymentIntent?.amount_received ?? invoice?.amount_paid ?? null;
  const providerAmountMatch = compareAmounts({
    actual: evidence.paymentObservation.providerActual,
    expected: {
      currency: session.currency,
      grossMinor: session.amount_subtotal,
      discountMinor: session.total_details?.amount_discount ?? 0,
      taxMinor: session.total_details?.amount_tax ?? 0,
      totalMinor: session.amount_total,
      cashPaidMinor: actualCashPaidMinor,
    },
  });
  const nativeAmountMatch = compareAmounts({
    actual: evidence.paymentObservation.nativeActual,
    expected: evidence.paymentObservation.providerActual,
  });
  return { providerAmountMatch, nativeAmountMatch };
}

async function readAcceptanceEvidence({ expectedAccountId }) {
  const receipt = await readBrowserReceipt({ expectedAccountId });
  const evidence = await readEventEvidence({ expectedAccountId });
  const listener = await readListenerEvidence({ expectedAccountId, runId: evidence.runId });
  if (receipt.runId !== evidence.runId || receipt.accountId !== evidence.accountId || receipt.mode !== evidence.mode
    || receipt.apiVersion !== evidence.apiVersion || JSON.stringify(receipt.product) !== JSON.stringify(evidence.product)
    || receipt.purchase.purchaseId !== evidence.purchaseId || receipt.purchase.checkoutSessionId !== evidence.checkoutSessionId) {
    fail({ code: "browser_payment_receipt_mismatch" });
  }
  return { receipt, evidence, listener };
}

async function readProviderPayment({ stripe, paymentIntentId, invoiceId }) {
  let paymentIntent = null;
  let invoice = null;
  if (paymentIntentId) {
    try {
      paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
    } catch {
      fail({ code: "provider_payment_intent_read_failed" });
    }
    if (paymentIntent.livemode) {
      fail({ code: "provider_payment_intent_scope_mismatch" });
    }
  }
  if (invoiceId) {
    try {
      invoice = await stripe.invoices.retrieve(invoiceId);
    } catch {
      fail({ code: "provider_invoice_read_failed" });
    }
    if (invoice.livemode) {
      fail({ code: "provider_invoice_scope_mismatch" });
    }
  }
  return { paymentIntent, invoice };
}

async function readOriginalEvents({ stripe, evidence, scope, expectedAccountId, session, paymentIntentId, invoiceId }) {
  const events = [];
  for (const eventId of evidence.originalEventIds) {
    let event;
    try {
      event = await stripe.events.retrieve(eventId);
    } catch {
      fail({ code: "provider_event_read_failed" });
    }
    const accountId = event.account ?? scope.accountId;
    const objectId = event.data?.object?.id ?? null;
    if (event.id !== eventId || event.livemode !== false || accountId !== expectedAccountId
      || !eventBelongsToCheckout({ event, evidence, session, paymentIntentId, invoiceId })) {
      fail({ code: "provider_event_mismatch" });
    }
    events.push({ id: event.id, type: event.type, accountId, mode: "test", objectId, created: event.created });
  }
  return events;
}

function selectPaymentState({ listener, evidence, session, invoice, paymentIntent }) {
  const forwardedStatuses = listener.forwards.filter((forward) => forward.eventId === evidence.delivery.eventId).map((forward) => forward.status);
  const listenerDeliveryVerified = evidence.delivery.received
    && listener.events.some((event) => event.id === evidence.delivery.eventId)
    && JSON.stringify(forwardedStatuses) === JSON.stringify(evidence.delivery.forwardStatuses)
    && forwardedStatuses.some((status) => status >= 200 && status < 300);
  const checkoutPaidStateMatch = session.status === "complete" && session.payment_status === "paid";
  const catalogPriceMatch = session.currency?.toUpperCase() === evidence.product.currency.toUpperCase()
    && session.amount_subtotal === evidence.product.amountMinor;
  const invoiceSubscriptionId = invoice ? getId(invoice.parent?.subscription_details?.subscription) : null;
  const invoiceStateMatch = !invoice || (invoice.status === "paid" && invoiceSubscriptionId === evidence.paymentObservation.subscriptionId);
  const paymentIntentStateMatch = !paymentIntent || paymentIntent.status === "succeeded";
  return {
    listenerDelivery: {
      verified: listenerDeliveryVerified,
      received: evidence.delivery.received,
      forwardStatuses: forwardedStatuses,
      events: listener.events,
      forwards: listener.forwards,
    },
    checkoutPaidStateMatch, catalogPriceMatch, invoiceStateMatch, paymentIntentStateMatch,
  };
}

async function readCheckoutSession({ stripe, evidence }) {
  let session;
  let lineItems;
  try {
    [session, lineItems] = await Promise.all([
      stripe.checkout.sessions.retrieve(evidence.checkoutSessionId, { expand: ["payment_intent"] }),
      stripe.checkout.sessions.listLineItems(evidence.checkoutSessionId, { limit: 100 }),
    ]);
  } catch {
    fail({ code: "provider_checkout_read_failed" });
  }
  const expectedMode = evidence.product.kind === "subscription" ? "subscription" : "payment";
  const prices = lineItems.data.filter((line) => getId(line.price) === evidence.product.priceId);
  const sessionSubscriptionId = getId(session.subscription);
  const sessionInvoiceId = getId(session.invoice);
  if (session.id !== evidence.checkoutSessionId || session.livemode || session.mode !== expectedMode
    || session.client_reference_id !== evidence.purchaseId
    || prices.length !== 1 || prices[0].quantity !== 1
    || (expectedMode === "subscription" && (sessionSubscriptionId !== evidence.paymentObservation.subscriptionId
      || sessionInvoiceId !== evidence.paymentObservation.invoiceId))
    || (expectedMode === "payment" && (sessionSubscriptionId !== null || sessionInvoiceId !== null))) {
    fail({ code: "provider_checkout_mismatch" });
  }
  const linkedPaymentIntentId = getId(session.payment_intent);
  if (evidence.paymentObservation.paymentIntentId !== linkedPaymentIntentId && expectedMode === "payment") {
    fail({ code: "provider_payment_intent_mismatch" });
  }
  return session;
}

async function readListenerEvidence({ expectedAccountId, runId }) {
  let value;
  try {
    value = JSON.parse(await readFile(process.env.PROMOTION_STRIPE_SANDBOX_LISTENER_EVIDENCE, "utf8"));
  } catch {
    fail({ code: "listener_evidence_unreadable" });
  }
  if (value.schemaVersion !== 1 || value.runId !== runId || value.accountId !== expectedAccountId || value.mode !== "test"
    || value.apiVersion !== "2026-08-26.dahlia" || value.ready !== true || !Array.isArray(value.events) || !Array.isArray(value.forwards)) {
    fail({ code: "listener_evidence_scope_mismatch" });
  }
  for (const event of value.events) {
    if (!/^evt_[A-Za-z0-9]+$/.test(event.id) || !/^[A-Za-z0-9_.]+$/.test(event.type)) {
      fail({ code: "listener_evidence_event_invalid" });
    }
  }
  for (const forward of value.forwards) {
    if ((forward.eventId !== null && !/^evt_[A-Za-z0-9]+$/.test(forward.eventId))
      || !Number.isSafeInteger(forward.status) || forward.status < 100 || forward.status > 599
      || forward.path !== "/api/stripe/webhook") {
      fail({ code: "listener_evidence_forward_invalid" });
    }
  }
  return { events: value.events, forwards: value.forwards };
}

function eventBelongsToCheckout({ event, evidence, session, paymentIntentId, invoiceId }) {
  const object = event.data?.object;
  const objectId = object?.id;
  if (event.type.startsWith("checkout.session.")) {
    return objectId === evidence.checkoutSessionId;
  }
  if (event.type.startsWith("payment_intent.")) {
    return objectId === paymentIntentId;
  }
  if (event.type.startsWith("invoice.")) {
    return objectId === invoiceId || objectId === getId(session.invoice);
  }
  if (event.type.startsWith("customer.subscription.")) {
    return objectId === getId(session.subscription);
  }
  if (event.type.startsWith("charge.")) {
    return getId(object?.payment_intent) === paymentIntentId;
  }
  return false;
}

function compareAmounts({ actual, expected }) {
  return Object.keys(expected).every((key) => key === "currency"
    ? typeof actual[key] === "string" && typeof expected[key] === "string" && actual[key].toUpperCase() === expected[key].toUpperCase()
    : actual[key] === expected[key]);
}

function getId(value) {
  return typeof value === "string" ? value : value?.id ?? null;
}

async function verifySubscriptionClock({ stripe, evidence }) {
  let clock;
  let customer;
  let subscription;
  let firstInvoice;
  let renewalInvoice;
  try {
    [clock, customer, subscription, firstInvoice, renewalInvoice] = await Promise.all([
      stripe.testHelpers.testClocks.retrieve(evidence.testClockId),
      stripe.customers.retrieve(evidence.customerId),
      stripe.subscriptions.retrieve(evidence.subscriptionId),
      stripe.invoices.retrieve(evidence.firstInvoiceId),
      stripe.invoices.retrieve(evidence.renewalInvoiceId),
    ]);
  } catch {
    fail({ code: "test_clock_evidence_read_failed" });
  }
  const customerClockId = typeof customer.test_clock === "string" ? customer.test_clock : customer.test_clock?.id;
  const subscriptionCustomerId = getId(subscription.customer);
  const firstCustomerId = getId(firstInvoice.customer);
  const renewalCustomerId = getId(renewalInvoice.customer);
  const firstSubscriptionId = invoiceSubscriptionId({ invoice: firstInvoice });
  const renewalSubscriptionId = invoiceSubscriptionId({ invoice: renewalInvoice });
  const subscriptionPriceIds = subscription.items.data.map((item) => item.price.id);
  const invoicePriceIds = [firstInvoice, renewalInvoice].map((invoice) => invoice.lines.data.map((line) => line.pricing?.price_details?.price));
  if (clock.livemode || clock.status !== "ready" || customer.livemode || customerClockId !== clock.id
    || subscription.livemode || subscriptionCustomerId !== customer.id) {
    fail({ code: "test_clock_subscription_mismatch" });
  }
  assertClockInvoices({ evidence, customer, subscription, firstInvoice, renewalInvoice, firstSubscriptionId, renewalSubscriptionId,
    firstCustomerId, renewalCustomerId, subscriptionPriceIds, invoicePriceIds });
  await verifyProviderPrice({ stripe, expectedAccountId: evidence.accountId, priceId: evidence.product.priceId,
    expected: { productId: evidence.product.productId, amountMinor: evidence.product.amountMinor,
      currency: evidence.product.currency, interval: evidence.product.interval } });
  return {
    testClockId: clock.id,
    customerId: customer.id,
    subscriptionId: subscription.id,
    firstInvoiceId: firstInvoice.id,
    renewalInvoiceId: renewalInvoice.id,
    firstInvoiceStatus: firstInvoice.status,
    renewalInvoiceStatus: renewalInvoice.status,
    clockStatus: clock.status,
    frozenTime: clock.frozen_time,
  };
}

function assertClockInvoices({ evidence, customer, subscription, firstInvoice, renewalInvoice, firstSubscriptionId, renewalSubscriptionId,
  firstCustomerId, renewalCustomerId, subscriptionPriceIds, invoicePriceIds }) {
  if (firstInvoice.livemode || renewalInvoice.livemode || firstInvoice.status !== "paid" || renewalInvoice.status !== "paid"
    || firstInvoice.id === renewalInvoice.id || firstSubscriptionId !== subscription.id || renewalSubscriptionId !== subscription.id
    || firstCustomerId !== customer.id || renewalCustomerId !== customer.id
    || !subscriptionPriceIds.includes(evidence.product.priceId) || invoicePriceIds.some((priceIds) => !priceIds.includes(evidence.product.priceId))
    || firstInvoice.amount_paid <= 0 || renewalInvoice.amount_paid <= 0 || firstInvoice.created >= renewalInvoice.created) {
    fail({ code: "test_clock_subscription_mismatch" });
  }
}

function invoiceSubscriptionId({ invoice }) {
  return getId(invoice.parent?.subscription_details?.subscription);
}

function fail({ code }) {
  throw Object.assign(new Error(code), { code });
}

main().catch((error) => {
  process.stderr.write(`${typeof error?.code === "string" ? error.code : "stripe_sandbox_verification_failed"}\n`);
  process.exitCode = 1;
});
