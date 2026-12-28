/** @aiPurpose Prove original native subscription ownership and independent renewal invoice money. */
import type Stripe from "stripe";
import { canonicalPaymentId, normalizeInvoicePayment, providerId, type CashEvidence } from "@xsaas/saas-server/modules/billing/commerce/facts/normalize.ts";
import type { DefinitionRef } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { SandboxClockCommand } from "./provider";
import type { ReferralSandboxEvidence, ReferralSandboxRow } from "../referral-payments/evidence";
import type { ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import { selectReferralPayment } from "@xsaas/saas-server/modules/promotion/referral-payments/policy.ts";
import { mergePaymentSnapshots } from "@xsaas/saas-server/modules/billing/commerce/facts/summary.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import type { GrantEffect } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";

const LEDGER_COMPONENTS = ["available", "held", "consumed", "expired", "reversed"] as const;

/** @aiUsage The source collector reads complete original native rows; no caller-authored financial projection is accepted. */
export function assertSandboxNativeRenewal({ scope, provider, evidence, prior }: {
  scope: SandboxSubscriptionScope; provider: SandboxRenewalProviderEvidence; evidence: ReferralSandboxEvidence; prior?: ReferralSandboxEvidence;
}) {
  assertSandboxRenewalProvider({ scope, evidence: provider });
  check(evidence.scope.purchaseId === scope.purchaseId && evidence.scope.accountId === scope.accountId
    && evidence.scope.mode === "test" && evidence.scope.buyerUserId === scope.buyerUserId
    && evidence.scope.buyerWorkspaceId === scope.buyerWorkspaceId, "native_scope");
  const { records } = evidence;
  const purchase = single(records.purchases);
  const binding = decode<ReferralSandboxRow>(purchase.bindingSnapshot);
  check(purchase.id === scope.purchaseId && purchase.actorId === scope.buyerUserId && purchase.workspaceId === scope.buyerWorkspaceId
    && purchase.productId === scope.productRef.id && purchase.productRevision === scope.productRef.revision
    && binding.productId === scope.productId && binding.priceId === scope.priceId
    && purchase.customerId === scope.customerId && purchase.subscriptionId === scope.subscriptionId
    && purchase.subscriptionItemId === scope.subscriptionItemId && purchase.checkoutSessionId === scope.checkoutSessionId, "native_purchase");
  const nativePayments = [scope.firstInvoiceId, provider.invoice.id].map((invoiceId) =>
    nativeInvoicePayment({ scope, provider, records, invoiceId }));
  assertNativeHistory({ scope, records, nativePayments });
  assertNativeRebates({ scope, provider, evidence, nativePayments });
  assertNativeBuckets(evidence);
  assertPurchasedCredit({ scope, records });
  if (prior) {
    for (const collection of ["grants", "buckets", "ledger", "sources", "fulfillments", "claims", "rewards"] as const) {
      check(canonical(records[collection]) === canonical(prior.records[collection]), "duplicate_changed:" + collection);
    }
    const receiptState = (rows: readonly ReferralSandboxRow[]) => rows.map((row) => {
      const { version: __version, updatedAt: __updatedAt, ...receipt } = decode<ReferralPaymentReceipt>(row.receipt);
      return { canonicalPaymentId: row.canonicalPaymentId, receipt };
    });
    check(canonical(receiptState(records.referralPayments)) === canonical(receiptState(prior.records.referralPayments)),
      "duplicate_changed:referralPayments");
  }
}

function nativeInvoicePayment({ scope, provider, records, invoiceId }: {
  scope: SandboxSubscriptionScope; provider: SandboxRenewalProviderEvidence;
  records: ReferralSandboxEvidence["records"]; invoiceId: string;
}) {
  const paymentId = sandboxInvoiceIdentity({ scope, invoiceId });
  const snapshots = records.snapshots.filter((row) => row.paymentId === paymentId).map((row) => decode<TrustedPaymentSnapshot>(row.snapshot));
  const payment = mergePaymentSnapshots({ snapshots, complete: true });
  check(payment, "native_invoice_snapshot");
  check(isNativeInvoiceSnapshot({ scope, invoiceId, payment }), "native_invoice_snapshot");
  const first = invoiceId === scope.firstInvoiceId;
  const normalized = normalizedInvoice({ scope, invoice: first ? provider.origin.invoice : provider.invoice,
    lines: first ? provider.origin.lines : provider.lines, cash: first ? provider.firstCash : provider.renewalCash, eventId: payment.eventId,
    eventCreatedAt: payment.eventCreatedAt, observedAt: payment.observedAt });
  for (const field of ["currency", "grossMinor", "discountMinor", "taxMinor", "totalMinor", "cashPaidMinor", "eligibleCashMinor", "paidAt"] as const) {
    check(payment[field] === normalized[field], "native_actual:" + field);
  }
  check(canonical(payment.discounts.map((discount) => canonical(discount)).sort())
    === canonical(normalized.discounts.map((discount) => canonical(discount)).sort()), "native_actual:discounts");
  check(first ? payment.checkoutSessionId === scope.checkoutSessionId : payment.checkoutSessionId === null, "native_session_lineage");
  const line = first ? provider.origin.lines[0] : provider.lines[0];
  const facts = records.paymentFacts.filter((row) => decode<ReferralSandboxRow>(row.fact).invoiceId === invoiceId && row.status === "paid");
  check(facts.length > 0 && facts.every((row) => row.processedAt !== null && row.purchaseId === scope.purchaseId
    && row.accountId === scope.accountId && row.providerMode === "test" && row.objectId === line.id
    && row.coverageKey === JSON.stringify([invoiceId, line.id]) && row.coverageStart === line.period.start * 1000
    && row.coverageEnd === line.period.end * 1000 && row.anchor === provider.origin.lines[0].period.start * 1000), "native_paid_coverage");
  if (!first) {
    check(facts.some((row) => provider.events.some((event) => event.id === row.eventId))
      && snapshots.some((snapshot) => provider.events.some((event) => event.id === snapshot.eventId)
        && isNativeInvoiceSnapshot({ scope, invoiceId, payment: snapshot })), "original_event_native_join");
  }
  return payment;
}

function isNativeInvoiceSnapshot({ scope, invoiceId, payment }: {
  scope: SandboxSubscriptionScope; invoiceId: string; payment: TrustedPaymentSnapshot;
}): boolean {
  return payment.completeness === "complete" && payment.state === "paid" && payment.source === "native_checkout"
    && payment.accountId === scope.accountId && payment.mode === "test" && payment.buyerId === scope.buyerUserId
    && payment.target.workspaceId === scope.buyerWorkspaceId && !payment.target.resource && payment.purchaseId === scope.purchaseId
    && payment.customerId === scope.customerId && payment.subscriptionId === scope.subscriptionId && payment.invoiceId === invoiceId;
}

function assertNativeHistory({ scope, records, nativePayments }: {
  scope: SandboxSubscriptionScope; records: ReferralSandboxEvidence["records"]; nativePayments: TrustedPaymentSnapshot[];
}) {
  const history = single(records.histories);
  const customers = decode<string[]>(history.customerIds);
  check(history.stage === "complete" && history.cursor === null && history.reviewReason === null
    && history.customerIndex === customers.length && customers.includes(scope.customerId)
    && Number(history.completeThrough) >= Math.max(...nativePayments.map((payment) => payment.paidAt!)), "complete_native_history");
}

function assertNativeRebates({ scope, provider, evidence, nativePayments }: {
  scope: SandboxSubscriptionScope; provider: SandboxRenewalProviderEvidence; evidence: ReferralSandboxEvidence; nativePayments: TrustedPaymentSnapshot[];
}) {
  const { records } = evidence;
  check(records.referralPayments.length === 2, "two_original_receipts");
  const previous = records.referralPayments.map((row) => decode<ReferralPaymentReceipt>(row.receipt));
  for (const [index, payment] of nativePayments.entries()) {
    const receipt = single(previous.filter((item) => item.canonicalPaymentId === payment.paymentId));
    const enrollment = receipt.enrollment;
    check(enrollment.enrollmentId === evidence.scope.enrollmentId && enrollment.rule.firstPayments === 2
      && enrollment.rule.paymentWindowSeconds === 90 * 86_400 && enrollment.rule.waitingSeconds === 120
      && payment.paidAt! < enrollment.paymentsUntil && payment.paidAt! >= enrollment.startsAt, "frozen_payment_window");
    const decision = selectReferralPayment({ enrollment, canonicalPaymentId: payment.paymentId, previous,
      now: provider.clock.frozen_time * 1000, history: { complete: true, payments: nativePayments.map((paid) => ({
        provider: "stripe", accountId: scope.accountId, mode: "test", canonicalPaymentId: paid.paymentId,
        buyerUserId: scope.buyerUserId, workspaceId: scope.buyerWorkspaceId, productRefs: paid.productRefs,
        currency: paid.currency!.toLowerCase(), eligibleCashMinor: paid.eligibleCashMinor, refundedEligibleMinor: paid.eligibleRefundedMinor,
        hasDiscount: paid.discounts.length > 0 || paid.discountMinor! > 0, discountAllowsReferral: paid.discountAllowsReferral ?? null,
        paidAt: paid.paidAt, status: "paid", completeness: paid.completeness, evidenceId: canonical([paid.paymentId, paid.eventId]),
      })) } });
    check(decision.status === "eligible" && decision.award.ordinal === index + 1
      && canonical(receipt.decision) === canonical(decision) && receipt.rewardId && receipt.originalAward
      && receipt.cumulativeRevokeQuantity === 0, "native_rebate_ordinal");
    assertNativeReward({ records, receipt, payment });
  }
}

function assertNativeReward({ records, receipt, payment }: {
  records: ReferralSandboxEvidence["records"]; receipt: ReferralPaymentReceipt; payment: TrustedPaymentSnapshot;
}) {
  const enrollment = receipt.enrollment;
  check(receipt.originalAward, "original_award");
  const reward = single(records.rewards.filter((row) => row.rewardId === receipt.rewardId));
  const claim = single(records.claims.filter((row) => row.claimId === reward.claimId));
  check(reward.status === "succeeded" && reward.sourceId === payment.paymentId && reward.sourceKind === "payment"
    && reward.quantity === receipt.originalAward.originalQuantity && reward.workspaceId === enrollment.target.workspaceId
    && claim.sourceId === payment.paymentId && claim.actorUserId === payment.buyerId
    && claim.campaignRevision === enrollment.campaignRevision && claim.campaignId === enrollment.campaignId, "original_renewal_reward");
  const grant = single(records.grants.filter((row) => row.sourceKind === "promotion" && row.sourceId === reward.rewardId));
  const fulfillment = single(records.fulfillments.filter((row) => row.grantId === grant.grantId));
  const effect = decode<GrantEffect>(fulfillment.effectSnapshot);
  check(fulfillment.status === "succeeded" && fulfillment.sourceId === reward.rewardId && effect.sourceId === reward.rewardId
    && effect.quantity === reward.quantity && effect.effect.kind === "credit_grant"
    && effect.effect.amount * effect.quantity === grant.amount && grant.workspaceId === enrollment.target.workspaceId, "original_rebate_grant");
}

function assertPurchasedCredit({ scope, records }: { scope: SandboxSubscriptionScope; records: ReferralSandboxEvidence["records"] }) {
  const purchased = records.grants.filter((row) => row.sourceKind === "purchase" && row.sourceId === scope.purchaseId);
  check(purchased.length === 1 && purchased[0].kind === "credit", "payment_once_single_grant");
  const purchasedEffect = decode<GrantEffect>(single(records.fulfillments.filter((row) => row.grantId === purchased[0].grantId)).effectSnapshot);
  check(purchasedEffect.effect.kind === "credit_grant" && purchasedEffect.effect.schedule.kind === "payment_once"
    && purchasedEffect.effect.amount * purchasedEffect.quantity === purchased[0].amount
    && purchasedEffect.key === purchased[0].sourceKey, "original_payment_once_effect");
}

function assertNativeBuckets({ scope, records }: ReferralSandboxEvidence) {
  for (const grant of records.grants) {
    single(records.buckets.filter((row) => row.grantId === grant.grantId));
  }
  for (const bucket of records.buckets) {
    const grant = single(records.grants.filter((row) => row.grantId === bucket.grantId));
    const source = single(records.sources.filter((row) => row.sourceRecordId === grant.sourceRecordId));
    check(source.sourceId === grant.sourceId && source.sourceKind === grant.sourceKind && source.workspaceId === bucket.workspaceId
      && grant.workspaceId === bucket.workspaceId && [scope.buyerWorkspaceId, scope.referrerWorkspaceId].includes(String(bucket.workspaceId)), "native_source_bucket");
    const entries = records.ledger.filter((row) => row.bucketId === bucket.bucketId);
    check(entries.length > 0 && entries.every((row) => records.events.some((event) => event.eventId === row.eventId
      && event.workspaceId === row.workspaceId)), "native_ledger_events");
    let total = 0;
    for (const component of LEDGER_COMPONENTS) {
      const amount = Number(bucket[component]);
      check(Number.isSafeInteger(amount) && amount >= 0
        && entries.reduce((sum, row) => sum + Number(row[component + "Delta"]), 0) === amount, "native_ledger_component:" + component);
      total += amount;
    }
    check(total === grant.amount, "native_bucket_conservation");
  }
}

function single<T>(rows: readonly T[]): T {
  check(rows.length === 1, "missing_or_ambiguous");
  return rows[0];
}

function decode<T>(value: unknown): T {
  return typeof value === "string" ? JSON.parse(value) : value as T;
}

export function assertSandboxSubscriptionOrigin({ scope, origin }: { scope: SandboxSubscriptionScope; origin: SandboxSubscriptionOrigin }): void {
  const { subscription, invoice, lines } = origin;
  check(scope.mode === "test" && scope.interval === "month" && scope.apiVersion === "2026-08-26.dahlia" && /^acct_[A-Za-z0-9]+$/.test(scope.accountId)
    && /^[a-z0-9][a-z0-9-]{0,63}$/.test(scope.runId) && scope.purchaseId.length > 0 && scope.purchaseId.length <= 100
    && Number.isSafeInteger(scope.runStartedAtSeconds) && scope.runStartedAtSeconds > 0, "scope");
  assertSession({ scope, origin });
  assertCustomer({ scope, origin });
  assertSubscription({ scope, origin });
  assertInvoice({ scope, invoice, lines, reason: "subscription_create" });
  check(invoice.id === scope.firstInvoiceId && invoice.created >= scope.runStartedAtSeconds
    && lines[0].period.start === subscription.billing_cycle_anchor, "first_invoice_anchor");
}

function assertSession({ scope, origin: { session } }: { scope: SandboxSubscriptionScope; origin: SandboxSubscriptionOrigin }) {
  check(session.id === scope.checkoutSessionId && session.id.startsWith("cs_test_") && session.livemode === false
    && session.mode === "subscription" && session.status === "complete" && session.payment_status === "paid"
    && session.client_reference_id === scope.purchaseId && providerId(session.customer) === scope.customerId
    && providerId(session.subscription) === scope.subscriptionId && providerId(session.invoice) === scope.firstInvoiceId, "session_origin");
}

function assertCustomer({ scope, origin: { session, customer } }: { scope: SandboxSubscriptionScope; origin: SandboxSubscriptionOrigin }) {
  check(customer.id === scope.customerId && !customer.livemode && customer.metadata.teamId === scope.buyerWorkspaceId
    && customer.created >= scope.runStartedAtSeconds && session.created >= scope.runStartedAtSeconds, "fresh_native_customer");
}

function assertSubscription({ scope, origin }: { scope: SandboxSubscriptionScope; origin: SandboxSubscriptionOrigin }) {
  const { subscription, customer } = origin;
  check(subscription.id === scope.subscriptionId && !subscription.livemode && providerId(subscription.customer) === customer.id
    && subscription.created >= scope.runStartedAtSeconds && subscription.status === "active" && !subscription.pending_update
    && subscription.trial_start === null && subscription.trial_end === null && subscription.schedule === null, "subscription_origin");
  check(origin.subscriptions.length === 1 && origin.subscriptions[0].id === subscription.id
    && origin.schedules.length === 0 && origin.quotes.length === 0 && !subscription.items.has_more
    && subscription.items.data.length === 1, "exclusive_customer_population");
  assertSubscriptionItem({ scope, subscription });
}

function assertSubscriptionItem({ scope, subscription }: { scope: SandboxSubscriptionScope; subscription: Stripe.Subscription }) {
  const item = subscription.items.data[0];
  check(item.id === scope.subscriptionItemId && item.price.id === scope.priceId && providerId(item.price.product) === scope.productId
    && item.price.livemode === false && item.quantity === 1 && item.price.currency === scope.currency
    && item.price.recurring?.interval === scope.interval && item.price.unit_amount === scope.amountMinor, "subscription_item");
}

/** An advancing attachment authorizes observation only; its saved target must become ready before renewal. */
export function selectSandboxClockAttachment({ command, origin, clock }: {
  command: SandboxClockCommand; origin: SandboxSubscriptionOrigin; clock: Stripe.TestHelpers.TestClock;
}): "pending" | "ready" {
  check(command.phase === "attach" && !clock.livemode && clock.name === command.name
    && providerId(origin.customer.test_clock) === clock.id && providerId(origin.subscription.test_clock) === clock.id, "attachment_ownership");
  if (clock.status === "ready") {
    check(clock.frozen_time === command.frozenTimeSeconds, "attachment_target");
    return "ready";
  }
  check(clock.status === "advancing" && Number.isSafeInteger(clock.frozen_time) && clock.frozen_time <= command.frozenTimeSeconds
    && clock.status_details.advancing?.target_frozen_time === command.frozenTimeSeconds, "attachment_unconfirmed");
  return "pending";
}

export function assertSandboxRenewalProvider({ scope, evidence }: { scope: SandboxSubscriptionScope; evidence: SandboxRenewalProviderEvidence }): void {
  assertSandboxSubscriptionOrigin({ scope, origin: evidence.origin });
  const { clock, advance, invoice, lines, events, firstEvents, wallObservedAtSeconds, firstCash, renewalCash, origin } = evidence;
  assertRenewalClock({ scope, evidence });
  assertInvoice({ scope, invoice, lines, reason: "subscription_cycle" });
  check(invoice.id !== scope.firstInvoiceId && invoice.created > origin.invoice.created
    && lines[0].period.start === origin.lines[0].period.end && lines[0].period.end > lines[0].period.start
    && lines[0].period.start === (advance.boundaryTimeSeconds ?? advance.frozenTimeSeconds) && lines[0].period.start <= clock.frozen_time
    && (!advance.renewalInvoiceId || advance.renewalInvoiceId === invoice.id)
    && invoice.status_transitions.paid_at! <= clock.frozen_time, "renewal_coverage");
  assertRenewalCash({ scope, evidence });
  assertRenewalEvents({ scope, evidence });
  const first = normalizedInvoice({ scope, invoice: origin.invoice, lines: origin.lines, cash: firstCash, eventId: firstEvents[0].id,
    eventCreatedAt: firstEvents[0].created * 1000, observedAt: wallObservedAtSeconds * 1000 });
  const renewal = normalizedInvoice({ scope, invoice, lines, cash: renewalCash, eventId: events[0].id,
    eventCreatedAt: events[0].created * 1000, observedAt: wallObservedAtSeconds * 1000 });
  check(first.completeness === "complete" && renewal.completeness === "complete" && first.reviewReasons.length === 0
    && renewal.reviewReasons.length === 0 && renewal.discountMinor === 0 && renewal.cashPaidMinor === scope.amountMinor
    && renewal.paymentId !== first.paymentId && renewal.checkoutSessionId === null, "native_money_reconciliation");
}

function assertRenewalClock({ scope, evidence: { clock, advance, origin } }: { scope: SandboxSubscriptionScope; evidence: SandboxRenewalProviderEvidence }) {
  check(advance.phase === "advance" && advance.clockId === clock.id && advance.scope.purchaseId === scope.purchaseId
    && advance.scope.accountId === scope.accountId && !clock.livemode && clock.status === "ready"
    && clock.frozen_time === advance.frozenTimeSeconds && clock.name === advance.name
    && providerId(origin.customer.test_clock) === clock.id && providerId(origin.subscription.test_clock) === clock.id, "renewal_clock");
}

function assertRenewalCash({ scope, evidence: { payments, invoice, firstCash, renewalCash } }: { scope: SandboxSubscriptionScope; evidence: SandboxRenewalProviderEvidence }) {
  check(payments.length === 1 && payments[0].status === "paid" && payments[0].livemode === false
    && providerId(payments[0].invoice) === invoice.id && payments[0].currency === scope.currency
    && payments[0].amount_paid === invoice.amount_paid && payments[0].payment.type === "payment_intent"
    && providerId(payments[0].payment.payment_intent) === renewalCash.paymentIntentIds[0], "invoice_payment_receipt");
  for (const cash of [firstCash, renewalCash]) {
    check(cash.reviewReasons.length === 0 && cash.paymentIntentIds.length === 1 && cash.chargeIds.length === 1
      && cash.cashPaidMinor !== null && cash.cashPaidMinor > 0 && cash.refundedMinor === 0 && !cash.disputed, "cash_unproved");
  }
  check(firstCash.paymentIntentIds[0] !== renewalCash.paymentIntentIds[0] && firstCash.chargeIds[0] !== renewalCash.chargeIds[0], "reused_cash_receipt");
}

function assertRenewalEvents({ scope, evidence }: { scope: SandboxSubscriptionScope; evidence: SandboxRenewalProviderEvidence }) {
  for (const { events, invoice } of [{ events: evidence.firstEvents, invoice: evidence.origin.invoice },
    { events: evidence.events, invoice: evidence.invoice }]) {
    check(events.length > 0 && new Set(events.map((event) => event.id)).size === events.length, "original_event_missing");
    for (const event of events) {
      assertSandboxInvoiceEvent({ scope, event, invoice, expectedType: "invoice.paid", wallObservedAtSeconds: evidence.wallObservedAtSeconds });
    }
  }
}

/** Raw event versions and wall timestamps are independent from the request pin and Test Clock invoice time. */
export function assertSandboxInvoiceEvent({ scope, event, invoice, expectedType, wallObservedAtSeconds }: {
  scope: SandboxSubscriptionScope; event: Stripe.Event; invoice: Stripe.Invoice;
  expectedType: SandboxInvoiceEventType; wallObservedAtSeconds: number;
}): void {
  check(event.id.startsWith("evt_") && event.type === expectedType && !event.livemode
    && (!event.account || event.account === scope.accountId), "original_event_scope");
  check(Number.isSafeInteger(wallObservedAtSeconds) && Number.isSafeInteger(event.created)
    && event.created >= scope.runStartedAtSeconds && event.created <= wallObservedAtSeconds, "original_event_wall_time");
  const signed = event.data.object;
  check(signed.object === "invoice" && signed.id === invoice.id && !signed.livemode
    && providerId(signed.customer) === scope.customerId && signed.currency === scope.currency, "original_event_invoice");
  check(!invoice.livemode && invoice.currency === scope.currency && providerId(invoice.customer) === scope.customerId
    && providerId(invoice.parent?.subscription_details?.subscription) === scope.subscriptionId, "original_event_current_origin");
  assertEventSubscription({ signed, subscriptionId: scope.subscriptionId });
  check(Number.isSafeInteger(signed.created) && signed.created > 0 && signed.created === invoice.created
    && signed.billing_reason === invoice.billing_reason && signed.amount_due === invoice.amount_due, "original_event_invoice_time_or_terms");
  assertInvoiceEventState({ signed, invoice, expectedType });
}

function assertInvoiceEventState({ signed, invoice, expectedType }: {
  signed: Stripe.Invoice; invoice: Stripe.Invoice; expectedType: SandboxInvoiceEventType;
}) {
  check(expectedType === "invoice.paid"
    ? signed.status === "paid" && invoice.status === "paid" && signed.amount_paid === invoice.amount_paid
      && Number.isSafeInteger(signed.status_transitions.paid_at) && signed.status_transitions.paid_at! >= signed.created
      && signed.status_transitions.paid_at === invoice.status_transitions.paid_at
    : signed.status === "open" && signed.amount_paid === 0 && signed.status_transitions.paid_at === null, "original_event_state");
}

function assertEventSubscription({ signed, subscriptionId }: { signed: Stripe.Invoice; subscriptionId: string }) {
  const current = providerId(signed.parent?.subscription_details?.subscription);
  const legacy = "subscription" in signed ? signed.subscription : undefined;
  const legacyId = typeof legacy === "string" ? providerId(legacy)
    : legacy && typeof legacy === "object" && "id" in legacy && typeof legacy.id === "string" ? providerId({ id: legacy.id }) : null;
  check((legacy === undefined || legacy === null || legacyId !== null)
    && (current !== null || legacyId !== null) && (current === null || current === subscriptionId)
    && (legacyId === null || legacyId === subscriptionId), "original_event_subscription");
}

function normalizedInvoice({ scope, invoice, lines, cash, eventId, eventCreatedAt, observedAt }: {
  scope: SandboxSubscriptionScope; invoice: Stripe.Invoice; lines: Stripe.InvoiceLineItem[]; cash: CashEvidence; eventId: string;
  eventCreatedAt: number; observedAt: number;
}) {
  return normalizeInvoicePayment({ scope: { provider: "stripe", accountId: scope.accountId, mode: "test" },
    owner: { source: "native_checkout", target: { workspaceId: scope.buyerWorkspaceId }, buyerId: scope.buyerUserId,
      purchaseId: scope.purchaseId, productRefs: [scope.productRef], nativeLine: { productId: scope.productId, priceId: scope.priceId, quantity: 1 } },
    invoice, lines, cash, eventId, eventCreatedAt, observedAt, complete: true });
}

function assertInvoice({ scope, invoice, lines, reason }: {
  scope: SandboxSubscriptionScope; invoice: Stripe.Invoice; lines: Stripe.InvoiceLineItem[]; reason: string;
}) {
  assertSandboxInvoiceOwnership({ scope, invoice, lines });
  check(invoice.status === "paid" && invoice.billing_reason === reason && invoice.amount_paid > 0 && invoice.amount_paid === invoice.total
    && Number.isSafeInteger(invoice.status_transitions.paid_at) && invoice.status_transitions.paid_at! >= invoice.created
    && invoice.status_transitions.paid_at! >= lines[0].period.start && invoice.status_transitions.paid_at! < lines[0].period.end
    && invoice.amount_shipping === 0 && invoice.starting_balance === 0 && invoice.ending_balance === 0
    && invoice.total_taxes?.every((tax) => tax.amount === 0) !== false, "invoice_scope_or_amount");
}

/** @aiUsage Ownership is identical before finalization and after payment; money and lifecycle stage are checked by callers. */
export function assertSandboxInvoiceOwnership({ scope, invoice, lines }: {
  scope: SandboxSubscriptionScope; invoice: Stripe.Invoice; lines: Stripe.InvoiceLineItem[];
}) {
  check(invoice.livemode === false && providerId(invoice.customer) === scope.customerId
    && providerId(invoice.parent?.subscription_details?.subscription) === scope.subscriptionId
    && invoice.currency === scope.currency && lines.length === 1, "invoice_scope_or_amount");
  const line = lines[0];
  check(line.quantity === 1 && line.currency === scope.currency && line.subtotal === scope.amountMinor
    && line.pricing?.price_details?.price === scope.priceId && line.pricing.price_details.product === scope.productId
    && line.parent?.subscription_item_details?.subscription_item === scope.subscriptionItemId
    && !line.parent.subscription_item_details.proration && line.period.end > line.period.start, "invoice_line");
}

export function sandboxInvoiceIdentity({ scope, invoiceId }: { scope: SandboxSubscriptionScope; invoiceId: string }) {
  return canonicalPaymentId({ scope: { provider: "stripe", accountId: scope.accountId, mode: "test" }, kind: "invoice", id: invoiceId });
}

function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("sandbox_subscription_evidence:" + code);
  }
}

export interface SandboxSubscriptionScope {
  runId: string; runStartedAtSeconds: number; accountId: string; mode: "test"; apiVersion: string;
  buyerUserId: string; buyerWorkspaceId: string; purchaseId: string; checkoutSessionId: string; customerId: string;
  subscriptionId: string; subscriptionItemId: string; firstInvoiceId: string; productId: string; priceId: string;
  productRef: DefinitionRef; currency: string; amountMinor: number; interval: "month" | "year";
}
export interface SandboxSubscriptionOrigin {
  session: Stripe.Checkout.Session; customer: Stripe.Customer; subscription: Stripe.Subscription; invoice: Stripe.Invoice;
  lines: Stripe.InvoiceLineItem[]; subscriptions: Stripe.Subscription[]; schedules: Stripe.SubscriptionSchedule[]; quotes: Stripe.Quote[];
}
export interface SandboxRenewalProviderEvidence {
  origin: SandboxSubscriptionOrigin; clock: Stripe.TestHelpers.TestClock; advance: SandboxClockCommand;
  invoice: Stripe.Invoice; lines: Stripe.InvoiceLineItem[]; payments: Stripe.InvoicePayment[]; events: Stripe.Event[];
  firstEvents: Stripe.Event[]; wallObservedAtSeconds: number;
  firstCash: CashEvidence; renewalCash: CashEvidence;
}

type SandboxInvoiceEventType = "invoice.paid" | "invoice.payment_failed" | "invoice.payment_action_required";
