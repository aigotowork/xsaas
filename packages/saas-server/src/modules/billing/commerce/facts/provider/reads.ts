/** @aiPurpose Bounded provider reads that prove captured cash and cumulative refund identities. */
import type Stripe from "stripe";
import type { CashEvidence } from "../normalize";
import { providerId } from "../normalize";

export const PROVIDER_PAGE_SIZE = 100;
const MAX_FACT_PAGES = 10;
const MAX_PAYMENT_RECEIPTS = 10;

/** @aiPurpose Bound provider pagination. @aiUsage Propagate complete=false; a truncated list never proves absence. */
export async function readProviderPages<T extends { id: string }>(input: {
  fetchPage: (cursor?: string) => Promise<{ data: T[]; has_more: boolean }>;
}): Promise<{ data: T[]; complete: boolean }> {
  const data: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_FACT_PAGES; page += 1) {
    const result = await input.fetchPage(cursor);
    data.push(...result.data);
    if (!result.has_more) {
      return { data, complete: true };
    }
    const next = result.data.at(-1)?.id;
    if (!next || next === cursor) {
      return { data, complete: false };
    }
    cursor = next;
  }
  return { data, complete: false };
}

/** @aiPurpose Prove invoice cash allocation. @aiUsage External records or a charge shared with other invoices require review. */
export async function readInvoiceCash({ stripe, invoice }: { stripe: Stripe; invoice: Stripe.Invoice }): Promise<CashEvidence> {
  const evidence = emptyCashEvidence();
  const payments = await readProviderPages({ fetchPage: (cursor) => stripe.invoicePayments.list({ invoice: invoice.id,
    status: "paid", limit: PROVIDER_PAGE_SIZE, ...(cursor ? { starting_after: cursor } : {}) }) });
  if (!payments.complete) {
    evidence.reviewReasons.push("invoice_payments_incomplete");
  }
  if (payments.data.length > MAX_PAYMENT_RECEIPTS) {
    return { ...evidence, cashPaidMinor: null, refundedMinor: null, reviewReasons: ["invoice_payment_receipts_limit"] };
  }
  const charges = new Set<string>();
  for (const payment of payments.data) {
    if (!invoicePaymentMatches({ payment, invoice })) {
      evidence.reviewReasons.push("invoice_payment_mismatch");
      continue;
    }
    const charge = await readInvoicePaymentCharge({ stripe, payment, evidence });
    if (!charge || charges.has(charge.id) || charge.amount_captured !== payment.amount_paid) {
      evidence.reviewReasons.push("cash_payment_allocation_unproven");
      continue;
    }
    charges.add(charge.id);
    await appendChargeEvidence({ stripe, charge, currency: invoice.currency, customerId: providerId(invoice.customer), livemode: invoice.livemode, evidence });
  }
  if (evidence.reviewReasons.some((reason) => reason === "invoice_payments_incomplete" || reason === "invoice_payment_mismatch"
    || reason === "cash_payment_allocation_unproven" || reason === "charge_amount_unconfirmed")) {
    evidence.cashPaidMinor = null;
    evidence.refundedMinor = null;
  }
  return evidence;
}

/** @aiPurpose Prove one-time captured cash. @aiUsage A completed free session has no charge and carries zero cash. */
export async function readCheckoutCash({ stripe, session }: { stripe: Stripe; session: Stripe.Checkout.Session }): Promise<CashEvidence> {
  const evidence = emptyCashEvidence();
  const intentId = providerId(session.payment_intent);
  if (!intentId) {
    if (session.payment_status === "paid") {
      evidence.cashPaidMinor = null;
      evidence.refundedMinor = null;
      evidence.reviewReasons.push("cash_payment_missing");
    }
    return evidence;
  }
  evidence.paymentIntentIds.push(intentId);
  const intent = await stripe.paymentIntents.retrieve(intentId, { expand: ["latest_charge"] });
  const latest = intent.latest_charge;
  const charge = typeof latest === "string" ? await stripe.charges.retrieve(latest) : latest;
  if (charge && intent.status === "succeeded") {
    await appendChargeEvidence({ stripe, charge, currency: session.currency, customerId: providerId(session.customer), livemode: session.livemode, evidence });
  } else if (session.payment_status === "paid") {
    evidence.reviewReasons.push("cash_charge_unconfirmed");
    evidence.cashPaidMinor = null;
    evidence.refundedMinor = null;
  }
  return evidence;
}

function emptyCashEvidence(): CashEvidence {
  return { cashPaidMinor: 0, paymentIntentIds: [], chargeIds: [], refunds: [], refundedMinor: 0,
    disputed: false, disputeIds: [], reviewReasons: [] };
}

async function appendChargeEvidence({ stripe, charge, currency, customerId, livemode, evidence }: {
  stripe: Stripe; charge: Stripe.Charge; currency: string | null; customerId: string | null; livemode: boolean; evidence: CashEvidence;
}): Promise<void> {
  evidence.chargeIds.push(charge.id);
  if (!chargeAmountConfirmed({ charge, currency, customerId, livemode })) {
    evidence.reviewReasons.push("charge_amount_unconfirmed");
  }
  evidence.cashPaidMinor = (evidence.cashPaidMinor ?? 0) + charge.amount_captured;
  evidence.refundedMinor = (evidence.refundedMinor ?? 0) + charge.amount_refunded;
  evidence.disputed ||= charge.disputed;
  await appendRefundEvidence({ stripe, charge, evidence });
  if (charge.disputed) {
    const disputes = await readProviderPages({ fetchPage: (cursor) => stripe.disputes.list({ charge: charge.id, limit: PROVIDER_PAGE_SIZE,
      ...(cursor ? { starting_after: cursor } : {}) }) });
    evidence.disputeIds.push(...disputes.data.map((dispute) => dispute.id));
    if (!disputes.complete || disputes.data.length === 0) {
      evidence.reviewReasons.push("dispute_history_incomplete");
    }
  }
}

function invoicePaymentMatches({ payment, invoice }: { payment: Stripe.InvoicePayment; invoice: Stripe.Invoice }): boolean {
  return providerId(payment.invoice) === invoice.id && payment.currency === invoice.currency && payment.status === "paid"
    && payment.livemode === invoice.livemode && payment.amount_paid !== null
    && Number.isSafeInteger(payment.amount_paid) && payment.amount_paid >= 0;
}

async function readInvoicePaymentCharge({ stripe, payment, evidence }: {
  stripe: Stripe; payment: Stripe.InvoicePayment; evidence: CashEvidence;
}): Promise<Stripe.Charge | null> {
  if (payment.payment.type === "payment_intent") {
    const intentId = providerId(payment.payment.payment_intent);
    if (intentId) {
      evidence.paymentIntentIds.push(intentId);
      const intent = await stripe.paymentIntents.retrieve(intentId, { expand: ["latest_charge"] });
      const latest = intent.latest_charge;
      return typeof latest === "string" ? stripe.charges.retrieve(latest) : latest;
    }
  } else if (payment.payment.type === "charge") {
    const chargeId = providerId(payment.payment.charge);
    if (chargeId) {
      return stripe.charges.retrieve(chargeId);
    }
  }
  return null;
}

function chargeAmountConfirmed({ charge, currency, customerId, livemode }: {
  charge: Stripe.Charge; currency: string | null; customerId: string | null; livemode: boolean;
}): boolean {
  return charge.paid && charge.status === "succeeded" && charge.currency === currency && charge.livemode === livemode
    && Boolean(customerId) && providerId(charge.customer) === customerId && Number.isSafeInteger(charge.amount_captured)
    && charge.amount_captured >= 0 && Number.isSafeInteger(charge.amount_refunded) && charge.amount_refunded >= 0
    && charge.amount_refunded <= charge.amount_captured;
}

async function appendRefundEvidence({ stripe, charge, evidence }: {
  stripe: Stripe; charge: Stripe.Charge; evidence: CashEvidence;
}): Promise<void> {
  const refunds = await readProviderPages({ fetchPage: (cursor) => stripe.refunds.list({ charge: charge.id, limit: PROVIDER_PAGE_SIZE,
    ...(cursor ? { starting_after: cursor } : {}) }) });
  let refunded = 0;
  for (const refund of refunds.data) {
    evidence.refunds.push({ refundId: refund.id, chargeId: charge.id, amountMinor: refund.amount,
      status: refund.status ?? "unknown", occurredAt: refund.created * 1000 });
    if (providerId(refund.charge) !== charge.id || refund.currency !== charge.currency || !Number.isSafeInteger(refund.amount) || refund.amount < 0) {
      evidence.reviewReasons.push("refund_receipt_mismatch");
    } else if (refund.status === "succeeded") {
      refunded += refund.amount;
    } else if (refund.status !== "failed" && refund.status !== "canceled") {
      evidence.reviewReasons.push("refund_pending");
    }
  }
  if (!refunds.complete || refunded !== charge.amount_refunded) {
    evidence.reviewReasons.push("refund_history_incomplete");
  }
}
