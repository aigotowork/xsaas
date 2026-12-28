/** @aiPurpose Prove original Checkout identity independently from cash or financial fulfillment. */
import type Stripe from "stripe";
import type { Purchase } from "../contracts";
import type { CheckoutLink } from "../../model/index";
import { providerId } from "../facts/normalize";
import { stripeCheckoutDiscount } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { assertInvoiceLineage } from "../invoice-lineage";
import type { CheckoutRecoveryReason, CheckoutSessionObservation } from "./contracts";

export interface CheckoutSessionProof {
  observation: CheckoutSessionObservation;
  link: CheckoutLink | null;
}
export interface CheckoutSessionEvidence {
  purchase: Purchase;
  returnUrl: string;
  session: Stripe.Checkout.Session;
  lines: { data: Stripe.LineItem[]; complete: boolean };
  invoice?: { value: Stripe.Invoice; lines: Stripe.InvoiceLineItem[]; complete: boolean };
}

export function proveOriginalCheckout(input: CheckoutSessionEvidence): CheckoutSessionProof {
  const { purchase, session } = input;
  const reasons: CheckoutRecoveryReason[] = [];
  checkSessionIdentity({ input, reasons });
  const customerId = providerId(session.customer);
  const subscriptionId = providerId(session.subscription);
  checkSavedSessionLinks({ purchase, session, customerId, subscriptionId, reasons });
  const status = checkoutSessionStatus(session.status);
  const paymentStatus = checkoutPaymentStatus(session.payment_status);
  if (status === "unknown" || paymentStatus === "unknown" || !Number.isSafeInteger(session.expires_at)
    || (status === "open" && !session.url)) {
    reasons.push("session_state_unknown");
  }
  checkOriginalLines({ input, reasons });
  const expected = purchase.discountSnapshot;
  const discounts = session.discounts ?? [];
  if (!originalDiscountMatches({ snapshot: expected, discounts })
    || (expected && session.expires_at !== Math.floor(expected.createBefore / 1000))) {
    reasons.push("session_discount_mismatch");
  }
  const subscriptionItemId = originalSubscriptionItem({ input, reasons });
  const identity = reasons.some((reason) => reason.endsWith("mismatch")) ? "mismatch" : reasons.length ? "incomplete" : "verified";
  return {
    observation: {
      sessionId: session.id, status, paymentStatus, customerId, subscriptionId,
      invoiceId: providerId(session.invoice), expiresAt: session.expires_at * 1000, identity, reasons
    },
    link: identity === "verified" ? {
      sessionId: session.id, url: status === "open" ? session.url : null,
      customerId, subscriptionId, subscriptionItemId
    } : null
  };
}

function originalDiscountMatches({ snapshot, discounts }: {
  snapshot: Purchase["discountSnapshot"]; discounts: NonNullable<Stripe.Checkout.Session["discounts"]>;
}): boolean {
  const selected = stripeCheckoutDiscount(snapshot);
  if (!selected || !snapshot) {
    return discounts.length === 0;
  }
  if (discounts.length !== 1) {
    return false;
  }
  const couponId = providerId(discounts[0].coupon);
  const promotionCodeId = providerId(discounts[0].promotion_code);
  // A selected Code need not echo its parent Coupon; any supplied parent must still match.
  return "promotion_code" in selected
    ? promotionCodeId === selected.promotion_code && (couponId === null || couponId === snapshot.couponId)
    : couponId === selected.coupon && promotionCodeId === null;
}

function checkSessionIdentity({ input, reasons }: { input: CheckoutSessionEvidence; reasons: CheckoutRecoveryReason[] }): void {
  const { purchase, session } = input;
  if (!session.client_reference_id || !session.integration_identifier || !session.success_url || !session.cancel_url) {
    reasons.push("session_identity_incomplete");
  }
  if (session.object !== "checkout.session" || session.client_reference_id !== purchase.id
    || session.integration_identifier !== `billing_${purchase.id}` || session.livemode !== (purchase.binding.mode === "live")
    || session.mode !== (purchase.binding.verifiedPrice.interval ? "subscription" : "payment") || session.ui_mode !== "hosted_page"
    || session.recovered_from !== null || session.payment_link !== null
    || (session.success_url !== null && session.success_url !== input.returnUrl)
    || (session.cancel_url !== null && session.cancel_url !== input.returnUrl)) {
    reasons.push("session_identity_mismatch");
  }
}

function checkOriginalLines({ input, reasons }: { input: CheckoutSessionEvidence; reasons: CheckoutRecoveryReason[] }): void {
  if (!input.lines.complete) {
    reasons.push("session_lines_incomplete");
  }
  const { purchase, session } = input;
  const line = input.lines.data[0];
  const price = line?.price;
  const expected = purchase.binding.verifiedPrice;
  if (input.lines.data.length !== 1 || !price || line.quantity !== purchase.quantity || price.id !== purchase.binding.priceId
    || providerId(price.product) !== purchase.binding.productId || price.unit_amount !== expected.amountMinor
    || price.currency !== expected.currency || session.currency !== expected.currency || price.livemode !== session.livemode
    || price.type !== (expected.interval ? "recurring" : "one_time")
    || (expected.interval ? price.recurring?.interval !== expected.interval || price.recurring.interval_count !== 1
      : price.recurring !== null)) {
    reasons.push("session_lines_mismatch");
  }
}

function originalSubscriptionItem({ input, reasons }: { input: CheckoutSessionEvidence; reasons: CheckoutRecoveryReason[] }): string | null {
  const { session, purchase, invoice } = input;
  if (session.mode !== "subscription") {
    return null;
  }
  if (!session.invoice && session.status !== "complete") {
    if (purchase.subscriptionItemId !== null) {
      reasons.push("session_invoice_incomplete");
    }
    return null;
  }
  if (!invoice || !invoice.complete) {
    reasons.push("session_invoice_incomplete");
    return null;
  }
  try {
    assertInvoiceLineage({ session, invoice: invoice.value, original: invoice.value });
  } catch {
    reasons.push("session_invoice_mismatch");
  }
  const line = invoice.lines[0];
  const item = line?.parent?.subscription_item_details;
  if (invoice.lines.length !== 1 || line.quantity !== purchase.quantity || item?.proration !== false
    || !item.subscription_item || line.pricing?.price_details?.price !== purchase.binding.priceId
    || line.pricing.price_details.product !== purchase.binding.productId
    || invoice.value.currency !== purchase.binding.verifiedPrice.currency
    || (purchase.subscriptionItemId !== null && item.subscription_item !== purchase.subscriptionItemId)) {
    reasons.push("session_invoice_mismatch");
    return null;
  }
  return item.subscription_item;
}

export function checkoutSessionStatus(value: unknown): CheckoutSessionObservation["status"] {
  switch (value) {
    case "open": return "open";
    case "complete": return "complete";
    case "expired": return "expired";
    default: return "unknown";
  }
}

export function checkoutPaymentStatus(value: unknown): CheckoutSessionObservation["paymentStatus"] {
  switch (value) {
    case "paid": return "paid";
    case "unpaid": return "unpaid";
    case "no_payment_required": return "no_payment_required";
    default: return "unknown";
  }
}

function checkSavedSessionLinks({ purchase, session, customerId, subscriptionId, reasons }: {
  purchase: Purchase; session: Stripe.Checkout.Session; customerId: string | null; subscriptionId: string | null;
  reasons: CheckoutRecoveryReason[];
}): void {
  if ((purchase.checkoutSessionId !== null && purchase.checkoutSessionId !== session.id)
    || (purchase.customerId !== null && purchase.customerId !== customerId)
    || (purchase.subscriptionId !== null && purchase.subscriptionId !== subscriptionId)) {
    reasons.push("session_links_mismatch");
  }
}
