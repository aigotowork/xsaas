/** @aiPurpose Pure Stripe monetary reconciliation with unknown amounts and allocations sent to review. */
import type Stripe from "stripe";
import type { BillingTarget, DefinitionRef } from "../../catalog/contracts";
import type { ProviderScope } from "../contracts";
import type { ActualDiscount, MonetaryLine, PaymentRefund, TrustedPaymentSnapshot } from "./contracts";
import type { CheckoutDiscountSnapshot } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";

export interface PaymentOwner {
  source: TrustedPaymentSnapshot["source"];
  target: BillingTarget;
  buyerId: string | null;
  purchaseId: string | null;
  productRefs: DefinitionRef[];
  reviewReasons?: string[];
  discountSnapshot?: CheckoutDiscountSnapshot | null;
  nativeLine?: { productId: string; priceId: string; quantity: number };
}

export interface CashEvidence {
  cashPaidMinor: number | null;
  paymentIntentIds: string[];
  chargeIds: string[];
  refunds: PaymentRefund[];
  refundedMinor: number | null;
  disputed: boolean;
  disputeIds: string[];
  reviewReasons: string[];
}

interface SnapshotContext {
  scope: ProviderScope;
  owner: PaymentOwner;
  eventId: string;
  eventCreatedAt: number;
  observedAt: number;
  cash: CashEvidence;
  complete: boolean;
}

/** @aiPurpose Stable financial identity. @aiUsage Use the invoice identity for invoice-backed sessions. */
export function canonicalPaymentId({ scope, kind, id }: { scope: ProviderScope; kind: "invoice" | "payment_intent" | "checkout"; id: string }): string {
  return JSON.stringify([scope.provider, scope.accountId, scope.mode, kind, id]);
}

/** @aiPurpose Reconcile invoice cash and line amounts. @aiUsage Signed nonpaid events supply unsettledState even if current evidence has settled. */
export function normalizeInvoicePayment(input: SnapshotContext & {
  invoice: Stripe.Invoice; lines: readonly Stripe.InvoiceLineItem[]; checkoutSessionId?: string; unsettledState?: "failed" | "pending";
}): TrustedPaymentSnapshot {
  const { invoice, cash } = input;
  const discounts = invoiceDiscounts({ invoice, lines: input.lines });
  const lines = input.lines.map(invoiceMonetaryLine);
  const state = input.unsettledState ?? (invoice.status === "paid" ? invoice.total === 0 && cash.cashPaidMinor === 0 ? "free" : "paid" : "pending");
  const reviewReasons = [...cash.reviewReasons, ...(input.owner.reviewReasons ?? [])];
  reviewReasons.push(...invoiceReviewReasons({ invoice, originalLines: input.lines, lines, cash, state }));
  const total = minor(invoice.total);
  const credit = total !== null && total === cash.cashPaidMinor && !hasInvoiceCredits(invoice) ? 0 : null;
  return finishSnapshot({ input, reviewReasons, snapshot: {
    ...baseSnapshot(input), paymentId: canonicalPaymentId({ scope: input.scope, kind: "invoice", id: invoice.id }),
    customerId: providerId(invoice.customer) ?? "", subscriptionId: providerId(invoice.parent?.subscription_details?.subscription),
    invoiceId: invoice.id, checkoutSessionId: input.checkoutSessionId ?? null, state,
    paidAt: !input.unsettledState && invoice.status_transitions.paid_at ? invoice.status_transitions.paid_at * 1000 : null,
    currency: invoice.currency?.toUpperCase() ?? null, grossMinor: sum(input.lines.map((line) => line.subtotal)),
    discountMinor: sum((invoice.total_discount_amounts ?? []).map((amount) => amount.amount)),
    taxMinor: sum((invoice.total_taxes ?? []).map((tax) => tax.amount)), totalMinor: total, creditMinor: credit,
    lines, discounts,
  }, shippingMinor: minor(invoice.amount_shipping) });
}

/** @aiPurpose Reconcile one-time Checkout receipts. @aiUsage Signed completion establishes paid time; free sessions carry zero cash. */
export function normalizeCheckoutPayment(input: SnapshotContext & { session: Stripe.Checkout.Session; lines: readonly Stripe.LineItem[]; paidAt: number | null; failed?: boolean }): TrustedPaymentSnapshot {
  const { session } = input;
  const intentId = providerId(session.payment_intent);
  const state = checkoutPaymentState({ session, failed: input.failed });
  const lines = input.lines.map((line): MonetaryLine => ({ lineId: line.id, productId: providerId(line.price?.product),
    priceId: line.price?.id ?? null, quantity: line.quantity, grossMinor: minor(line.amount_subtotal),
    discountMinor: minor(line.amount_discount), taxMinor: minor(line.amount_tax), totalMinor: minor(line.amount_total) }));
  const discounts = checkoutDiscounts({ session, lines: input.lines });
  const reviewReasons = [...input.cash.reviewReasons, ...(input.owner.reviewReasons ?? [])];
  if (input.lines.some((line) => line.currency !== session.currency)) {
    reviewReasons.push("line_currency_mismatch");
  }
  if (lines.some((line) => line.totalMinor === null)
    || lines.reduce((total, line) => total + (line.totalMinor ?? 0), 0) + (session.total_details?.amount_shipping ?? 0) !== session.amount_total) {
    reviewReasons.push("checkout_line_totals_unreconciled");
  }
  if ((state === "paid" || state === "free") && input.cash.cashPaidMinor !== session.amount_total) {
    reviewReasons.push("checkout_cash_reconciliation");
  }
  return finishSnapshot({ input, reviewReasons, snapshot: {
    ...baseSnapshot(input), paymentId: canonicalPaymentId({ scope: input.scope, kind: intentId ? "payment_intent" : "checkout", id: intentId ?? session.id }),
    customerId: providerId(session.customer) ?? "", subscriptionId: providerId(session.subscription),
    checkoutSessionId: session.id, invoiceId: null, state, paidAt: state === "free" ? session.created * 1000 : input.paidAt,
    currency: session.currency?.toUpperCase() ?? null, grossMinor: minor(session.amount_subtotal),
    discountMinor: minor(session.total_details?.amount_discount), taxMinor: minor(session.total_details?.amount_tax),
    totalMinor: minor(session.amount_total), creditMinor: 0, lines, discounts,
  }, shippingMinor: minor(session.total_details?.amount_shipping ?? 0) });
}

function baseSnapshot(input: SnapshotContext) {
  const { source, target, buyerId, purchaseId, productRefs } = input.owner;
  return { ...input.scope, source, target, buyerId, purchaseId, productRefs,
    eventId: input.eventId, eventCreatedAt: input.eventCreatedAt, observedAt: input.observedAt,
    ...input.cash, eligibleCashMinor: null, eligibleRefundedMinor: null, refundAllocation: "review" as const,
    discountAllowsReferral: null, completeness: "review" as const, reviewReasons: [] as string[] };
}

function finishSnapshot({ input, snapshot, shippingMinor, reviewReasons }: {
  input: SnapshotContext; snapshot: TrustedPaymentSnapshot; shippingMinor: number | null; reviewReasons: string[];
}): TrustedPaymentSnapshot {
  reviewReasons.push(...snapshotReviewReasons({ snapshot, shippingMinor, complete: input.complete }));
  const eligible = snapshot.cashPaidMinor !== null && snapshot.taxMinor !== null && shippingMinor !== null
    ? snapshot.cashPaidMinor - snapshot.taxMinor - shippingMinor : null;
  if (eligible !== null && eligible < 0) {
    reviewReasons.push("cash_tax_allocation");
  }
  const refund = allocateRefund({ snapshot, shippingMinor, eligible });
  if (refund.refundAllocation === "review") {
    reviewReasons.push("refund_allocation_unknown");
  }
  const reasons = [...new Set(reviewReasons)];
  const eligibleSettlement = reasons.length === 0 && (snapshot.state === "paid" || snapshot.state === "free");
  return { ...snapshot, refundAllocation: refund.refundAllocation, eligibleCashMinor: eligibleSettlement ? eligible : null,
    eligibleRefundedMinor: eligibleSettlement ? refund.eligibleRefundedMinor : null,
    discountAllowsReferral: discountReferralConsent({ snapshot, adopted: input.owner.discountSnapshot }),
    completeness: reasons.length === 0 ? "complete" : "review", reviewReasons: reasons };
}

function snapshotReviewReasons({ snapshot, shippingMinor, complete }: {
  snapshot: TrustedPaymentSnapshot; shippingMinor: number | null; complete: boolean;
}): string[] {
  const reviewReasons = snapshotIdentityReviewReasons({ snapshot, complete });
  if ([snapshot.grossMinor, snapshot.discountMinor, snapshot.taxMinor, snapshot.totalMinor, snapshot.creditMinor, snapshot.cashPaidMinor, snapshot.refundedMinor, shippingMinor]
    .some((amount) => amount === null || !Number.isSafeInteger(amount) || amount < 0)) {
    reviewReasons.push("monetary_amount_incomplete");
  }
  if (snapshot.lines.length === 0 || snapshot.lines.some(incompleteLineIdentity)) {
    reviewReasons.push("line_identity_incomplete");
  }
  if (snapshot.discounts.some((discount) => !discount.couponId)) {
    reviewReasons.push("discount_identity_incomplete");
  }
  if (snapshot.discountMinor !== null && snapshot.discountMinor > 0 && snapshot.discounts.length === 0) {
    reviewReasons.push("discount_identity_incomplete");
  }
  if (snapshot.state === "paid" && snapshot.paidAt === null) {
    reviewReasons.push("paid_time_unknown");
  }
  if (snapshot.disputed) {
    reviewReasons.push("payment_disputed");
  }
  return reviewReasons;
}

function allocateRefund({ snapshot, shippingMinor, eligible }: {
  snapshot: TrustedPaymentSnapshot; shippingMinor: number | null; eligible: number | null;
}): Pick<TrustedPaymentSnapshot, "refundAllocation" | "eligibleRefundedMinor"> {
  let refundAllocation: TrustedPaymentSnapshot["refundAllocation"] = "none";
  let eligibleRefundedMinor: number | null = 0;
  if (snapshot.refundedMinor !== null && snapshot.refundedMinor > 0) {
    if (snapshot.refundedMinor === snapshot.cashPaidMinor) {
      refundAllocation = "full";
      eligibleRefundedMinor = eligible;
    } else if (snapshot.lines.length === 1 && snapshot.taxMinor === 0 && shippingMinor === 0 && snapshot.creditMinor === 0) {
      refundAllocation = "single_line";
      eligibleRefundedMinor = snapshot.refundedMinor;
    } else {
      refundAllocation = "review";
      eligibleRefundedMinor = null;
    }
  }
  return { refundAllocation, eligibleRefundedMinor };
}

function discountReferralConsent({ snapshot, adopted }: {
  snapshot: TrustedPaymentSnapshot; adopted: PaymentOwner["discountSnapshot"];
}): boolean | null {
  return snapshot.discountMinor === 0 && snapshot.discounts.length === 0 ? true
    : adopted && adopted.accountId === snapshot.accountId && adopted.mode === snapshot.mode && snapshot.discounts.length > 0
    && snapshot.discounts.every((discount) => discount.couponId === adopted.couponId && discount.promotionCodeId === adopted.promotionCodeId)
    ? adopted.combinesWithReferral ?? null : null;
}

function hasInvoiceCredits(invoice: Stripe.Invoice): boolean {
  return invoice.starting_balance !== 0 || invoice.pre_payment_credit_notes_amount !== 0 || invoice.post_payment_credit_notes_amount !== 0;
}

function invoiceDiscounts({ invoice, lines }: { invoice: Stripe.Invoice; lines: readonly Stripe.InvoiceLineItem[] }): ActualDiscount[] {
  const discounts = invoice.discounts.map((discount) => actualDiscount({ discount,
    amountMinor: invoice.total_discount_amounts?.find((amount) => providerId(amount.discount) === providerId(discount))?.amount ?? null }));
  for (const line of lines) {
    for (const amount of line.discount_amounts ?? []) {
      if (!discounts.some((discount) => discount.discountId === providerId(amount.discount))) {
        discounts.push(actualDiscount({ discount: amount.discount, amountMinor: amount.amount }));
      }
    }
  }
  return discounts;
}

function checkoutPaymentState({ session, failed }: { session: Stripe.Checkout.Session; failed?: boolean }): TrustedPaymentSnapshot["state"] {
  if (session.payment_status === "paid") {
    return "paid";
  }
  if (session.status === "complete" && session.payment_status === "no_payment_required" && session.amount_total === 0) {
    return "free";
  }
  return session.status === "expired" || failed ? "failed" : "pending";
}

function checkoutDiscounts({ session, lines }: { session: Stripe.Checkout.Session; lines: readonly Stripe.LineItem[] }): ActualDiscount[] {
  const discounts: ActualDiscount[] = [];
  for (const line of lines) {
    for (const discount of line.discounts ?? []) {
      discounts.push(actualDiscount({ discount: discount.discount, amountMinor: discount.amount }));
    }
  }
  if (discounts.length === 0) {
    for (const discount of session.discounts ?? []) {
      discounts.push({ discountId: null, couponId: providerId(discount.coupon), promotionCodeId: providerId(discount.promotion_code),
        amountMinor: session.discounts?.length === 1 ? minor(session.total_details?.amount_discount) : null });
    }
  }
  return discounts;
}

function actualDiscount({ discount, amountMinor }: { discount: string | Stripe.Discount | Stripe.DeletedDiscount; amountMinor: number | null }): ActualDiscount {
  return { discountId: providerId(discount), couponId: typeof discount === "string" ? null : providerId(discount.source.coupon),
    promotionCodeId: typeof discount === "string" ? null : providerId(discount.promotion_code), amountMinor };
}

function invoiceLineTotal(line: Stripe.InvoiceLineItem): number | null {
  const discount = sum((line.discount_amounts ?? []).map((amount) => amount.amount));
  const tax = sum((line.taxes ?? []).map((amount) => amount.amount));
  return discount !== null && tax !== null ? minor(line.subtotal - discount + tax) : null;
}

/** @aiPurpose Normalize Stripe expanded links. @aiUsage Retain null when no provider identity is known. */
export function providerId(value: string | { id: string } | null | undefined): string | null {
  return typeof value === "string" ? value : value?.id ?? null;
}

function minor(value: number | null | undefined): number | null {
  return value !== undefined && value !== null && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function sum(values: readonly number[]): number | null {
  const total = values.reduce((amount, value) => amount + value, 0);
  return values.every((value) => minor(value) !== null) ? minor(total) : null;
}

function invoiceMonetaryLine(line: Stripe.InvoiceLineItem): MonetaryLine {
  return {
    lineId: line.id, productId: line.pricing?.price_details?.product ?? null,
    priceId: providerId(line.pricing?.price_details?.price), quantity: line.quantity,
    grossMinor: minor(line.subtotal), discountMinor: sum((line.discount_amounts ?? []).map((amount) => amount.amount)),
    taxMinor: sum((line.taxes ?? []).map((tax) => tax.amount)), totalMinor: invoiceLineTotal(line),
  };
}

function invoiceReviewReasons({ invoice, originalLines, lines, cash, state }: {
  invoice: Stripe.Invoice; originalLines: readonly Stripe.InvoiceLineItem[]; lines: MonetaryLine[];
  cash: CashEvidence; state: TrustedPaymentSnapshot["state"];
}): string[] {
  const reviewReasons: string[] = [];
  if (hasInvoiceCredits(invoice)
    || originalLines.some((line) => line.pretax_credit_amounts?.some((credit) => credit.type !== "discount"))) {
    reviewReasons.push("invoice_credit_allocation");
  }
  reviewReasons.push(...invoiceLineReviewReasons({ invoice, originalLines, lines }));
  if (invoice.amount_paid !== cash.cashPaidMinor || (state === "paid" && invoice.total !== cash.cashPaidMinor)) {
    reviewReasons.push("invoice_cash_reconciliation");
  }
  return reviewReasons;
}

function invoiceLineReviewReasons({ invoice, originalLines, lines }: {
  invoice: Stripe.Invoice; originalLines: readonly Stripe.InvoiceLineItem[]; lines: MonetaryLine[];
}): string[] {
  const reviewReasons: string[] = [];
  if (originalLines.some((line) => line.currency !== invoice.currency)) {
    reviewReasons.push("line_currency_mismatch");
  }
  if (lines.some((line) => line.totalMinor === null)
    || lines.reduce((total, line) => total + (line.totalMinor ?? 0), 0) + invoice.amount_shipping !== invoice.total) {
    reviewReasons.push("invoice_line_totals_unreconciled");
  }
  if (originalLines.some((line) => line.amount < 0 || line.parent?.subscription_item_details?.proration
    || line.parent?.invoice_item_details?.proration || (line.quantity_decimal !== null && Number(line.quantity_decimal) !== line.quantity))) {
    reviewReasons.push("invoice_line_allocation");
  }
  return reviewReasons;
}

function incompleteLineIdentity(line: MonetaryLine): boolean {
  return !line.productId || !line.priceId || line.quantity === null || !Number.isSafeInteger(line.quantity) || line.quantity < 1;
}

function snapshotIdentityReviewReasons({ snapshot, complete }: {
  snapshot: TrustedPaymentSnapshot; complete: boolean;
}): string[] {
  const reviewReasons: string[] = [];
  if (!complete) {
    reviewReasons.push("provider_pagination_incomplete");
  }
  if (!snapshot.buyerId || snapshot.target.resource) {
    reviewReasons.push("buyer_attribution_unproven");
  }
  if (snapshot.source === "legacy_subscription" && snapshot.productRefs.length === 0) {
    reviewReasons.push("legacy_product_mapping_unknown");
  }
  if (!snapshot.customerId || !snapshot.currency || !/^[A-Z]{3}$/.test(snapshot.currency)) {
    reviewReasons.push("payment_identity_incomplete");
  }
  return reviewReasons;
}
