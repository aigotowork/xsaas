/** @aiPurpose Prove the third original invoice's failure and captured recovery without weakening P2 ownership. */
import type Stripe from "stripe";
import { assertSandboxInvoiceOwnership, assertSandboxInvoiceEvent, sandboxInvoiceIdentity, type SandboxRenewalProviderEvidence } from "../subscription-renewal/evidence";
import { normalizeInvoicePayment, providerId, type CashEvidence } from "@xsaas/saas-server/modules/billing/commerce/facts/normalize.ts";
import type { SandboxRecoveryPlan } from "./plan";

/** @aiUsage Supply bounded actual provider reads; the original listener delivery is checked separately. */
export function assertSandboxThirdInvoice({ plan, accepted, evidence, state }: {
  plan: SandboxRecoveryPlan; accepted: SandboxRenewalProviderEvidence; evidence: SandboxThirdInvoiceEvidence;
  state: "draft" | "unsettled" | "paid";
}): void {
  const { scope } = plan;
  const { invoice, lines, clock, customer, subscription } = evidence;
  assertThirdPopulation({ plan, evidence });
  assertSandboxInvoiceOwnership({ scope, invoice, lines });
  assertThirdCoverage({ plan, accepted, evidence });
  assertSandboxRecoveryOrigin({ plan, customer, subscription });
  const item = subscription.items.data[0];
  check(item.current_period_start === plan.boundary && item.current_period_end === lines[0].period.end, "current_item_period");
  check(clock.id === plan.clockId && !clock.livemode && clock.name === accepted.clock.name && clock.status === "ready"
    && clock.frozen_time >= plan.boundary && clock.frozen_time < lines[0].period.end, "current_clock");
  if (state === "draft") {
    check(invoice.status === "draft" && invoice.amount_paid === 0 && invoice.status_transitions.paid_at === null, "third_draft");
    return;
  }
  check(invoice.amount_shipping === 0 && invoice.starting_balance === 0 && invoice.ending_balance === 0
    && invoice.total_taxes?.every((tax) => tax.amount === 0) !== false, "third_financial_scope");
  const normalized = normalizeThirdInvoice({ plan, evidence, state });
  if (state === "unsettled") {
    assertUnsettled({ plan, evidence, normalized });
  } else {
    assertPaid({ plan, accepted, evidence, normalized });
  }
}

function normalizeThirdInvoice({ plan, evidence, state }: EvidenceInput & { state: "unsettled" | "paid" }) {
  const { scope } = plan;
  const { invoice, lines } = evidence;
  const events = assertSandboxRecoveryEvents({ plan, evidence, state });
  const normalized = normalizeInvoicePayment({ scope: { provider: "stripe", accountId: scope.accountId, mode: "test" },
    owner: { source: "native_checkout", buyerId: scope.buyerUserId, target: { workspaceId: scope.buyerWorkspaceId },
      purchaseId: scope.purchaseId, productRefs: [scope.productRef], nativeLine: { productId: scope.productId, priceId: scope.priceId, quantity: 1 } },
    invoice, lines, cash: evidence.cash, complete: true, eventId: events[0].id, eventCreatedAt: events[0].created * 1000,
    observedAt: evidence.wallObservedAtSeconds * 1000,
    ...(state === "unsettled" ? { unsettledState: plan.experiment === "decline" ? "failed" as const : "pending" as const } : {}) });
  check(normalized.paymentId === sandboxInvoiceIdentity({ scope, invoiceId: invoice.id }) && normalized.checkoutSessionId === null
    && (state === "paid" ? normalized.completeness === "complete" && normalized.reviewReasons.length === 0
      : normalized.reviewReasons.length === 1 && normalized.reviewReasons[0] === "monetary_amount_incomplete"), "third_normalization");
  return normalized;
}

function assertThirdPopulation({ plan, evidence: { invoices, invoice } }: EvidenceInput) {
  const { scope } = plan;
  check(invoices.length === 3 && new Set(invoices.map((row) => row.id)).size === 3
    && invoices.some((row) => row.id === scope.firstInvoiceId && row.status === "paid")
    && invoices.some((row) => row.id === plan.secondInvoiceId && row.status === "paid")
    && invoices.some((row) => row.id === invoice.id) && invoice.id !== scope.firstInvoiceId
    && invoice.id !== plan.secondInvoiceId, "exact_third_population");
}

function assertThirdCoverage({ plan, accepted, evidence: { invoice, lines } }: EvidenceInput & { accepted: SandboxRenewalProviderEvidence }) {
  const { scope } = plan;
  check(invoice.billing_reason === "subscription_cycle" && invoice.collection_method === "charge_automatically"
    && lines[0].period.start === plan.boundary && lines[0].period.end > plan.boundary
    && invoice.created >= accepted.invoice.created && !invoice.from_invoice
    && invoice.total === scope.amountMinor && invoice.amount_due === scope.amountMinor, "third_invoice");
}

/** @aiUsage Reuse stable ownership before any provider mutation, allowing canceled only during exact cleanup. */
export function assertSandboxRecoveryOrigin({ plan, customer, subscription, cleanup = false }: {
  plan: SandboxRecoveryPlan; customer: Stripe.Customer; subscription: Stripe.Subscription; cleanup?: boolean;
}) {
  const { scope } = plan;
  check(customer.id === scope.customerId && !customer.livemode && customer.metadata.teamId === scope.buyerWorkspaceId
    && providerId(customer.test_clock) === plan.clockId && subscription.id === scope.subscriptionId
    && !subscription.livemode && providerId(subscription.customer) === customer.id
    && providerId(subscription.test_clock) === plan.clockId && (cleanup ? ["active", "past_due", "canceled"] : ["active", "past_due"]).includes(subscription.status)
    && !subscription.schedule && !subscription.pending_update && !subscription.pause_collection
    && !subscription.items.has_more && subscription.items.data.length === 1, "current_origin");
  assertCurrentItem({ plan, subscription });
}

function assertCurrentItem({ plan: { scope }, subscription }: { plan: SandboxRecoveryPlan; subscription: Stripe.Subscription }) {
  const item = subscription.items.data[0];
  check(item.id === scope.subscriptionItemId && item.price.id === scope.priceId && providerId(item.price.product) === scope.productId
    && item.quantity === 1 && item.price.currency === scope.currency && item.price.unit_amount === scope.amountMinor
    && item.price.recurring?.interval === "month" && subscription.collection_method === "charge_automatically"
    && subscription.trial_start === null && subscription.trial_end === null, "current_item");
}

/** Shared provider/native event proof; raw historical attempts remain distinct from the current invoice state. */
export function assertSandboxRecoveryEvents({ plan, evidence, state }: {
  plan: SandboxRecoveryPlan; evidence: Pick<SandboxThirdInvoiceEvidence, "invoice" | "events" | "wallObservedAtSeconds">;
  state: "paid" | "unsettled";
}): Stripe.Event[] {
  const expectedType = state === "paid" ? "invoice.paid"
    : plan.experiment === "decline" ? "invoice.payment_failed" : "invoice.payment_action_required";
  const events = evidence.events.filter((event) => event.type === expectedType);
  check(events.length > 0 && new Set(events.map((event) => event.id)).size === events.length, "original_event_missing");
  for (const event of events) {
    assertSandboxInvoiceEvent({ scope: plan.scope, event, invoice: evidence.invoice, expectedType,
      wallObservedAtSeconds: evidence.wallObservedAtSeconds });
  }
  return events;
}

function assertUnsettled({ plan, evidence, normalized }: EvidenceInput & { normalized: ReturnType<typeof normalizeInvoicePayment> }) {
  const { scope } = plan;
  const { invoice } = evidence;
    check(invoice.status === "open" && invoice.attempted && invoice.amount_paid === 0 && invoice.amount_remaining === invoice.total
      && invoice.status_transitions.paid_at === null && evidence.cash.cashPaidMinor === 0
      && evidence.cash.paymentIntentIds.length === 0 && evidence.cash.chargeIds.length === 0
      && normalized.paidAt === null && normalized.eligibleCashMinor === null && normalized.eligibleRefundedMinor === null,
    "unsettled_cash");
    const intent = evidence.attemptIntent;
    check(intent && !intent.livemode && intent.customerId === scope.customerId && intent.currency === scope.currency
      && intent.amount === scope.amountMinor && intent.amount_received === 0
      && (plan.experiment === "decline" ? intent.status === "requires_payment_method" && intent.errorCode === "card_declined"
        : intent.status === "requires_action" && intent.requiresAction), "unsettled_intent");
}

function assertPaid({ plan, accepted, evidence, normalized }: EvidenceInput & { accepted: SandboxRenewalProviderEvidence; normalized: ReturnType<typeof normalizeInvoicePayment> }) {
  const { scope } = plan;
  const { invoice, clock } = evidence;
    check(invoice.status === "paid" && invoice.amount_paid === invoice.total && invoice.amount_remaining === 0
      && normalized.state === "paid" && normalized.eligibleCashMinor === scope.amountMinor
      && Number.isSafeInteger(invoice.status_transitions.paid_at) && invoice.status_transitions.paid_at! >= invoice.created
      && invoice.status_transitions.paid_at! >= plan.boundary && invoice.status_transitions.paid_at! < evidence.lines[0].period.end
      && invoice.status_transitions.paid_at! <= clock.frozen_time && evidence.cash.paymentIntentIds.length === 1
      && evidence.cash.chargeIds.length === 1 && evidence.cash.refundedMinor === 0 && !evidence.cash.disputed, "paid_cash");
  assertPaidIntent({ plan, accepted, evidence });
}

function assertPaidIntent({ plan: { scope }, accepted, evidence }: EvidenceInput & { accepted: SandboxRenewalProviderEvidence }) {
  check(evidence.attemptIntent?.id === evidence.cash.paymentIntentIds[0] && evidence.attemptIntent.status === "succeeded"
      && evidence.attemptIntent.customerId === scope.customerId && !evidence.attemptIntent.livemode
      && evidence.attemptIntent.amount_received === scope.amountMinor && evidence.attemptIntent.latestChargeId === evidence.cash.chargeIds[0]
      && ![...accepted.firstCash.paymentIntentIds, ...accepted.renewalCash.paymentIntentIds].includes(evidence.cash.paymentIntentIds[0])
      && ![...accepted.firstCash.chargeIds, ...accepted.renewalCash.chargeIds].includes(evidence.cash.chargeIds[0]), "paid_cash");
}

function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("sandbox_invoice_recovery_evidence:" + code);
  }
}

export interface SandboxThirdInvoiceEvidence {
  invoice: Stripe.Invoice; lines: Stripe.InvoiceLineItem[]; invoices: Stripe.Invoice[]; cash: CashEvidence;
  customer: Stripe.Customer; subscription: Stripe.Subscription; clock: Stripe.TestHelpers.TestClock; events: Stripe.Event[];
  wallObservedAtSeconds: number;
  attemptIntent: { id: string; livemode: boolean; customerId: string | null; currency: string; amount: number;
    amount_received: number; status: Stripe.PaymentIntent.Status; errorCode: string | null; requiresAction: boolean; latestChargeId: string | null } | null;
}

interface EvidenceInput { plan: SandboxRecoveryPlan; evidence: SandboxThirdInvoiceEvidence }
