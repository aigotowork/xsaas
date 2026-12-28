/** @aiPurpose Verify refund identity, allocation and attribution through the injected Stripe projection. */
import type Stripe from "stripe";
import { expect, it, vi } from "vitest";
import type { PaymentFact } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import type { CommerceAnalytics, StripeAnalyticsProvider } from "../contracts";
import { createStripeCommerceProjection } from "../stripe-projection";
import { policyFixture } from "../../../catalog/fixtures";

vi.mock("server-only", () => ({}));
const OCCURRED_AT = 1_790_000_000_000;

it("requires one unambiguous original purchase before reading refunds or attribution", async () => {
  const h = harness();
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  try {
    const original = { purchaseId: "purchase-original", fact: paymentFact() };
    await h.projection.projectStripeRefunds({ charge: chargeFixture(), originals: [original, { ...original, purchaseId: "purchase-other" }], stripe: h.stripe });
    expect(log).toHaveBeenCalledWith("Commerce analytics skipped", { reason: "refund_context_ambiguous" });
    await h.projection.projectStripeRefunds({ charge: chargeFixture(), originals: [original, { ...original, fact: { ...original.fact, invoiceId: "in_other" } }], stripe: h.stripe });
    expect(log).toHaveBeenCalledWith("Commerce analytics skipped", { reason: "refund_allocation_unknown" });
    expect(h.stripe.invoicePayments.list).not.toHaveBeenCalled();
    expect(h.stripe.refunds.list).not.toHaveBeenCalled();
    expect(h.readSource).not.toHaveBeenCalled();
    expect(h.commerce.recordRefundSelections).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});

it("requires complete matching invoice allocation and projects only confirmed charge refunds once", async () => {
  const h = harness();
  const original = { purchaseId: "purchase-original", fact: paymentFact() };
  const input = { charge: chargeFixture(), originals: [original, original], stripe: h.stripe };
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  try {
    h.stripe.invoicePayments.list.mockResolvedValueOnce({ data: [{ invoice: "in_original", status: "paid", amount_paid: 1000 }], has_more: true });
    await h.projection.projectStripeRefunds(input);
    expect(h.stripe.refunds.list).not.toHaveBeenCalled();
    expect(h.readSource).not.toHaveBeenCalled();
    await h.projection.projectStripeRefunds(input);
    expect(h.stripe.invoicePayments.list).toHaveBeenLastCalledWith({ payment: { type: "payment_intent", payment_intent: "pi_original" }, limit: 100 });
    expect(h.stripe.refunds.list).toHaveBeenCalledWith({ charge: "ch_original", limit: 100 });
    expect(h.readSource).toHaveBeenCalledWith("commerce:context:purchase-original");
    expect(h.commerce.recordRefundSelections).toHaveBeenCalledOnce();
    expect(h.commerce.recordRefundSelections).toHaveBeenCalledWith({
      selections: [{ event: { name: "refund", params: { transaction_id: "stripe_test:invoice:in_original", currency: "USD" } }, sourceKey: "commerce:refund:stripe_test:invoice:in_original:re_original", occurredAt: OCCURRED_AT }],
      contextId: "original-context", sourceSurface: "provider",
    });
  } finally {
    log.mockRestore();
  }
});

function harness() {
  const commerce = { policy: policyFixture(), getCatalogItem: vi.fn(), bindContext: vi.fn(), recordCheckout: vi.fn(), recordProjection: vi.fn(), recordRefundSelections: vi.fn() } satisfies CommerceAnalytics;
  const readSource = vi.fn().mockResolvedValue("original-context");
  const refund = { id: "re_original", status: "succeeded", currency: "usd", charge: "ch_original", amount: 300, created: OCCURRED_AT / 1000 };
  const stripe = {
    invoicePayments: { list: vi.fn().mockResolvedValue({ data: [{ invoice: "in_original", status: "paid", amount_paid: 1000 }], has_more: false }) },
    paymentIntents: { retrieve: vi.fn() }, charges: { retrieve: vi.fn() },
    refunds: { list: vi.fn().mockResolvedValue({ data: [refund, { ...refund, id: "re_pending", status: "pending" }, { ...refund, id: "re_currency", currency: "eur" }, { ...refund, id: "re_charge", charge: "ch_other" }], has_more: false }) },
  } satisfies StripeAnalyticsProvider;
  return { commerce, readSource, stripe, projection: createStripeCommerceProjection({ commerce, contexts: { readSource } }) };
}

function paymentFact(): PaymentFact {
  return { provider: "stripe", accountId: "acct_original", mode: "test", eventId: "evt_original", objectId: "in_original", customerId: "cus_original",
    invoiceId: "in_original", paymentIntentId: "pi_original", productId: "prod_original", priceId: "price_original", coverageKey: "coverage-original", quantity: 1,
    status: "paid", coverageStart: OCCURRED_AT - 100_000, coverageEnd: OCCURRED_AT, anchor: OCCURRED_AT - 100_000, occurredAt: OCCURRED_AT - 1000 };
}

function chargeFixture(): Stripe.Charge {
  return { id: "ch_original", object: "charge", amount: 1000, amount_captured: 1000, amount_refunded: 300,
    application: null, application_fee: null, application_fee_amount: null, balance_transaction: null,
    billing_details: { address: null, email: null, name: null, phone: null, tax_id: null }, calculated_statement_descriptor: null,
    captured: true, created: (OCCURRED_AT - 1000) / 1000, currency: "usd", customer: "cus_original", description: null, disputed: false,
    failure_balance_transaction: null, failure_code: null, failure_message: null, fraud_details: null, livemode: false, metadata: {},
    on_behalf_of: null, outcome: null, paid: true, payment_intent: "pi_original", payment_method: null, payment_method_details: null,
    receipt_email: null, receipt_number: null, receipt_url: null, refunded: false, review: null,
    shipping: null, source: null, source_transfer: null, statement_descriptor: null, statement_descriptor_suffix: null,
    status: "succeeded", transfer_data: null, transfer_group: null };
}
