import { getStripe } from "@xsaas/saas-server/modules/billing/stripe.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Fake-provider coverage of checkout parameters and bounded monetary receipt reads. */
import { afterEach, describe, expect, test, vi } from "vitest";
import Stripe from "stripe";
import { stripeCheckoutSession, stripeInvoice } from "@xsaas/app/tests/fixtures/stripe-money.ts";
import { readCheckoutCash, readInvoiceCash, readProviderPages } from "./provider";
import { createStripeCheckoutProvider, handleCommerceStripeEvent } from "../stripe";
import { processPaymentFact } from "../payments";
import { recordMonetaryStripeEvent } from "./stripe-reader";
import type { Purchase } from "../contracts";
import { CHECKOUT_PROVIDER_RETRY_HORIZON_MS } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import type { TrustedPaymentSnapshot } from "./contracts";

const native = vi.hoisted(() => ({ create: vi.fn(), account: vi.fn(), context: vi.fn(), persist: vi.fn(), mapLegacy: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/modules/billing/stripe.ts", () => ({ getStripe: async () => ({ accounts: { retrieve: native.account }, checkout: { sessions: { create: native.create } } }) }));
vi.mock("@xsaas/app/config/server.ts", () => ({ getServerConfig: () => ({ billing: { scopeValid: true, accountId: "acct_fixture", mode: "test" } }) }));
vi.mock("../payments", () => ({ processPaymentFact: vi.fn() }));
vi.mock("./stripe-reader", () => ({ recordMonetaryStripeEvent: vi.fn() }));
vi.mock("./reader", () => ({ persistPaymentSnapshot: native.persist, createTrustedPaymentReader: () => ({ getPayment: async () => null }) }));
vi.mock("@xsaas/saas-server/modules/promotion/discounts/checkout/legacy.ts", () => ({ resolveLegacyCheckoutProduct: native.mapLegacy }));
vi.mock("@xsaas/saas-server/modules/analytics/producers/commerce/stripe-projection.ts", () => ({ projectStripeCheckout: vi.fn(), projectStripeInvoice: vi.fn(),
  projectStripeRefunds: vi.fn(), projectStripeSubscriptionEnd: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

describe("actual monetary adapter with fake persistence and provider", () => {
  test.each(["invoice.payment_failed", "invoice.payment_action_required"] as const)("native %s dispatch records money without a coverage fact", async (type) => {
    native.account.mockResolvedValue({ id: "acct_fixture" });
    native.context.mockReturnValue({ bindings: [nativePurchase().binding] });
    vi.mocked(recordMonetaryStripeEvent).mockClear();
    vi.mocked(processPaymentFact).mockClear();
    const event: Stripe.InvoicePaymentFailedEvent | Stripe.InvoicePaymentActionRequiredEvent = {
      id: "evt_nonpaid", object: "event", api_version: "2026-08-26.dahlia", account: "acct_fixture", created: 100,
      livemode: false, pending_webhooks: 1, request: null, type, data: { object: stripeInvoice() },
    };
    await handleCommerceStripeEvent({ event, stripe: await getStripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" }, runtime: { ...createTestBillingRuntime(), projection } });
    expect(recordMonetaryStripeEvent).toHaveBeenCalledWith(expect.objectContaining({ event }));
    expect(processPaymentFact).not.toHaveBeenCalled();
    vi.mocked(recordMonetaryStripeEvent).mockRejectedValueOnce(new Error("invoice_read_failed"));
    await expect(handleCommerceStripeEvent({ event, stripe: await getStripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" }, runtime: { ...createTestBillingRuntime(), projection } })).rejects.toThrow("invoice_read_failed");
    expect(processPaymentFact).not.toHaveBeenCalled();
  });

  test.each([
    { type: "invoice.payment_failed", state: "failed" },
    { type: "invoice.payment_action_required", state: "pending" },
  ] as const)("signed $type records nonpaid money before same-invoice recovery even after the live invoice is paid", async ({ type, state }) => {
    const adapter = await vi.importActual<typeof import("./stripe-reader")>("./stripe-reader");
    const fixture = adapterFixture({ nativePurchase: true });
    const snapshots: TrustedPaymentSnapshot[] = [];
    native.persist.mockImplementation(async ({ snapshot }: { snapshot: TrustedPaymentSnapshot }) => { snapshots.push(snapshot); });
    const scope = { provider: "stripe", accountId: "acct_fixture", mode: "test" } as const;
    const event: Stripe.InvoicePaymentFailedEvent | Stripe.InvoicePaymentActionRequiredEvent = {
      id: "evt_nonpaid", object: "event", api_version: "2026-08-26.dahlia", account: scope.accountId, created: 100,
      livemode: false, pending_webhooks: 1, request: null, type,
      data: { object: stripeInvoice({ status: "open", amount_paid: 0,
        status_transitions: { finalized_at: 100, paid_at: null, marked_uncollectible_at: null, voided_at: null } }) },
    };
    await adapter.recordMonetaryStripeEvent({ event, stripe: fixture.stripe, scope , runtime: fixture.runtime});
    expect(snapshots).toMatchObject([{ state, paidAt: null, eligibleCashMinor: null, eligibleRefundedMinor: null,
      invoiceId: "in_fixture", subscriptionId: "sub_fixture", customerId: "cus_fixture", purchaseId: "purchase_fixture" }]);
    const paid: Stripe.InvoicePaidEvent = { ...event, id: "evt_paid", type: "invoice.paid", data: { object: fixture.invoice } };
    await adapter.recordMonetaryStripeEvent({ event: paid, stripe: fixture.stripe, scope , runtime: fixture.runtime});
    expect(snapshots[1]).toMatchObject({ paymentId: snapshots[0].paymentId, state: "paid", paidAt: 100_000,
      completeness: "complete", eligibleCashMinor: 1000 });
  });

  test("legacy subscription money persists with no native catalog bindings", async () => {
    const adapter = await vi.importActual<typeof import("./stripe-reader")>("./stripe-reader");
    const fixture = adapterFixture();
    await adapter.recordStripeInvoice({ stripe: fixture.stripe, scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" },
      invoice: fixture.invoice, eventId: "evt_fixture", eventCreatedAt: 100_000 , runtime: fixture.runtime});
    expect(native.persist).toHaveBeenCalledWith(expect.objectContaining({ snapshot: expect.objectContaining({
      source: "legacy_subscription", purchaseId: null, buyerId: "buyer_fixture", completeness: "complete", eligibleCashMinor: 1000,
      productRefs: [{ id: "legacy_product_fixture", revision: 3 }],
    }) }));
    expect(native.mapLegacy).toHaveBeenCalledWith(expect.objectContaining({ priceId: "price_fixture", interval: "month" }));
  });

  test("a native invoice containing extra lines cannot allocate all cash to the pinned product", async () => {
    const adapter = await vi.importActual<typeof import("./stripe-reader")>("./stripe-reader");
    const fixture = adapterFixture({ nativePurchase: true, extraLine: true });
    await adapter.recordStripeInvoice({ stripe: fixture.stripe, scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" },
      invoice: fixture.invoice, eventId: "evt_fixture", eventCreatedAt: 100_000 , runtime: fixture.runtime});
    const snapshot = native.persist.mock.calls[0][0].snapshot;
    expect(snapshot).toMatchObject({ source: "native_checkout", purchaseId: "purchase_fixture", completeness: "review", eligibleCashMinor: null });
    expect(snapshot.reviewReasons).toContain("native_product_allocation_unproven");
  });

  test.each([
    { label: "original invoice", invoiceId: "in_fixture", customerId: "cus_fixture", copies: 1, hasMore: false, expected: "cs_fixture" },
    { label: "renewal invoice", invoiceId: "in_original", customerId: "cus_fixture", copies: 1, hasMore: false, expected: null },
    { label: "foreign customer", invoiceId: "in_fixture", customerId: "cus_foreign", copies: 1, hasMore: false, expected: null },
    { label: "ambiguous sessions", invoiceId: "in_fixture", customerId: "cus_fixture", copies: 2, hasMore: false, expected: null },
    { label: "incomplete sessions", invoiceId: "in_fixture", customerId: "cus_fixture", copies: 1, hasMore: true, expected: null },
  ])("invoice Checkout provenance requires unique complete provider proof: $label", async ({ invoiceId, customerId, copies, hasMore, expected }) => {
    const adapter = await vi.importActual<typeof import("./stripe-reader")>("./stripe-reader");
    const session = stripeCheckoutSession({ id: "cs_fixture", mode: "subscription", invoice: invoiceId,
      customer: customerId, subscription: "sub_fixture", client_reference_id: "purchase_fixture" });
    const fixture = adapterFixture({ nativePurchase: true, checkoutSessions: Array.from({ length: copies }, () => session), hasMoreCheckoutSessions: hasMore });
    await adapter.recordStripeInvoice({ stripe: fixture.stripe, scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" },
      invoice: fixture.invoice, eventId: "evt_fixture", eventCreatedAt: 100_000 , runtime: fixture.runtime});
    expect(native.persist.mock.calls[0][0].snapshot).toMatchObject({ checkoutSessionId: expected, completeness: "complete" });
  });

  test("a supplied Checkout Session cannot attribute a renewal to the original quote", async () => {
    const adapter = await vi.importActual<typeof import("./stripe-reader")>("./stripe-reader");
    const fixture = adapterFixture({ nativePurchase: true });
    await adapter.recordStripeInvoice({ stripe: fixture.stripe, scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" },
      invoice: fixture.invoice, session: stripeCheckoutSession({ id: "cs_fixture", mode: "subscription", invoice: "in_original",
        customer: "cus_fixture", subscription: "sub_fixture", client_reference_id: "purchase_fixture" }),
      eventId: "evt_fixture", eventCreatedAt: 100_000 , runtime: fixture.runtime});
    expect(native.persist.mock.calls[0][0].snapshot).toMatchObject({ checkoutSessionId: null, completeness: "complete" });
  });

  test.each([
    { interval: "month", intervalCount: 1, supported: true },
    { interval: "year", intervalCount: 1, supported: true },
    { interval: "day", intervalCount: 1, supported: false },
    { interval: "future_interval", intervalCount: 1, supported: false },
    { interval: "month", intervalCount: 2, supported: false },
  ])("legacy interval $interval with count $intervalCount maps only supported literal periods", async ({ interval, intervalCount, supported }) => {
    const adapter = await vi.importActual<typeof import("./stripe-reader")>("./stripe-reader");
    const fixture = adapterFixture({ interval, intervalCount });
    await adapter.recordStripeInvoice({ stripe: fixture.stripe, scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" },
      invoice: fixture.invoice, eventId: "evt_fixture", eventCreatedAt: 100_000 , runtime: fixture.runtime});
    if (supported) {
      expect(native.mapLegacy).toHaveBeenCalledWith(expect.objectContaining({ interval }));
    } else {
      expect(native.mapLegacy).not.toHaveBeenCalled();
    }
    expect(native.persist).toHaveBeenCalledWith(expect.objectContaining({ snapshot: expect.objectContaining({
      completeness: supported ? "complete" : "review", eligibleCashMinor: supported ? 1000 : null,
    }) }));
  });
});

describe("native checkout provider parameters", () => {
  test("uses exact promotion code and pinned expiry, with one discount and durable customer", async () => {
    native.account.mockResolvedValue({ id: "acct_fixture" });
    native.create.mockReset().mockResolvedValue({ id: "cs_fixture", url: "https://checkout.example.test/session", customer: "cus_fixture", subscription: null });
    const purchase = nativePurchase();
    const provider = await createStripeCheckoutProvider({ stripe: await getStripe(), config: getServerConfig().billing });
    await provider.createCheckout({ purchase, returnUrl: "https://app.example.test/billing", idempotencyKey: "fixed-key" });
    expect(native.create.mock.calls[0]).toEqual([expect.objectContaining({ customer: "cus_fixture", discounts: [{ promotion_code: "promo_fixture" }],
      expires_at: Math.floor(purchase.discountSnapshot!.createBefore / 1000) }), { idempotencyKey: "fixed-key" }]);
    expect(native.create.mock.calls[0][0]).not.toHaveProperty("customer_creation");
    expect(native.create.mock.calls[0][0]).not.toHaveProperty("allow_promotion_codes");
  });

  test("coupon fallback and historical customerless checkout keep their precise parameters", async () => {
    native.account.mockResolvedValue({ id: "acct_fixture" });
    native.create.mockReset().mockResolvedValue({ id: "cs_fixture", url: "https://checkout.example.test/session", customer: "cus_fixture", subscription: null });
    const purchase = nativePurchase();
    purchase.customerId = null;
    purchase.discountSnapshot!.promotionCodeId = null;
    const provider = await createStripeCheckoutProvider({ stripe: await getStripe(), config: getServerConfig().billing });
    await provider.createCheckout({ purchase, returnUrl: "https://app.example.test/billing", idempotencyKey: "fixed-key" });
    expect(native.create.mock.calls[0][0]).toMatchObject({ customer_creation: "always", discounts: [{ coupon: "coupon_fixture" }] });
    expect(native.create.mock.calls[0][0]).not.toHaveProperty("customer");
  });

  test("uncertain checkout older than the provider retry horizon never issues another POST", async () => {
    native.account.mockResolvedValue({ id: "acct_fixture" });
    native.create.mockReset();
    const purchase = nativePurchase();
    purchase.createdAt = Date.now() - CHECKOUT_PROVIDER_RETRY_HORIZON_MS;
    const provider = await createStripeCheckoutProvider({ stripe: await getStripe(), config: getServerConfig().billing });
    await expect(provider.createCheckout({ purchase, returnUrl: "https://app.example.test/billing", idempotencyKey: "fixed-key" }))
      .rejects.toMatchObject({ code: "billing_provider_unavailable" });
    expect(native.create).not.toHaveBeenCalled();
  });
});

describe("bounded Stripe monetary evidence", () => {
  test("continues provider pages and identifies an incomplete/stalled collection", async () => {
    const fetchPage = vi.fn().mockResolvedValueOnce({ data: [{ id: "first" }], has_more: true })
      .mockResolvedValueOnce({ data: [{ id: "second" }], has_more: false });
    expect(await readProviderPages({ fetchPage })).toEqual({ data: [{ id: "first" }, { id: "second" }], complete: true });
    expect(fetchPage.mock.calls).toEqual([[undefined], ["first"]]);
    expect(await readProviderPages({ fetchPage: async () => ({ data: [], has_more: true }) })).toEqual({ data: [], complete: false });
    let page = 0;
    const capped = await readProviderPages({ fetchPage: async () => ({ data: [{ id: String(page += 1) }], has_more: true }) });
    expect(capped).toMatchObject({ complete: false });
    expect(page).toBe(10);
  });

  test("uses paid invoice allocation and confirmed captured charge, never the current list price", async () => {
    const fixture = fakeStripe();
    const evidence = await readInvoiceCash({ stripe: fixture.stripe, invoice: invoice() });
    expect(evidence).toMatchObject({ cashPaidMinor: 1000, refundedMinor: 0, paymentIntentIds: ["pi_fixture"], chargeIds: ["ch_fixture"], reviewReasons: [] });
  });

  test.each([9, 10, 11])("a collection with %s pages respects the exact ten-page limit", async (pages) => {
    let calls = 0;
    const result = await readProviderPages({ fetchPage: async () => {
      calls += 1;
      return { data: [{ id: String(calls) }], has_more: calls < pages };
    } });
    expect(calls).toBe(Math.min(pages, 10));
    expect(result).toMatchObject({ complete: pages <= 10 });
    expect(result.data).toHaveLength(Math.min(pages, 10));
  });

  test.each([9, 10, 11])("an invoice with %s paid receipts respects the exact allocation limit", async (count) => {
    const fixture = fakeStripe();
    const retrieve = vi.fn().mockImplementation(async (id: string) => ({ status: "succeeded", latest_charge: {
      id: id.replace("pi_", "ch_"), currency: "usd", customer: "cus_fixture", livemode: false, paid: true,
      status: "succeeded", amount_captured: 1000, amount_refunded: 0, disputed: false,
    } }));
    Object.assign(fixture.stripe, { invoicePayments: { list: async () => ({ has_more: false, data: Array.from({ length: count }, (_, index) => ({
      id: "inpay_" + index, invoice: "in_fixture", currency: "usd", status: "paid", livemode: false, amount_paid: 1000,
      payment: { type: "payment_intent", payment_intent: "pi_" + index },
    })) }) }, paymentIntents: { retrieve } });
    const evidence = await readInvoiceCash({ stripe: fixture.stripe, invoice: invoice() });
    expect(evidence).toMatchObject({ cashPaidMinor: count <= 10 ? count * 1000 : null,
      refundedMinor: count <= 10 ? 0 : null, reviewReasons: count <= 10 ? [] : ["invoice_payment_receipts_limit"] });
    expect(retrieve).toHaveBeenCalledTimes(count <= 10 ? count : 0);
  });

  test("payment shared across invoices cannot be treated as fully allocated cash", async () => {
    const fixture = fakeStripe({ allocation: 600 });
    const evidence = await readInvoiceCash({ stripe: fixture.stripe, invoice: invoice() });
    expect(evidence.cashPaidMinor).toBeNull();
    expect(evidence.reviewReasons).toContain("cash_payment_allocation_unproven");
  });

  test("payment records and missing charges are unknown rather than cash", async () => {
    const fixture = fakeStripe({ paymentType: "payment_record" });
    const evidence = await readInvoiceCash({ stripe: fixture.stripe, invoice: invoice() });
    expect(evidence.cashPaidMinor).toBeNull();
    expect(evidence.reviewReasons).toContain("cash_payment_allocation_unproven");
  });

  test("refund list is fully paginated and successful IDs reconcile to cumulative charge refunds", async () => {
    const fixture = fakeStripe({ refunded: 300 });
    fixture.refunds.mockResolvedValueOnce({ data: [refund({ id: "re_first", amount: 100 })], has_more: true })
      .mockResolvedValueOnce({ data: [refund({ id: "re_second", amount: 200 })], has_more: false });
    const evidence = await readInvoiceCash({ stripe: fixture.stripe, invoice: invoice() });
    expect(evidence).toMatchObject({ cashPaidMinor: 1000, refundedMinor: 300, reviewReasons: [] });
    expect(evidence.refunds.map((item) => item.refundId)).toEqual(["re_first", "re_second"]);
    expect(fixture.refunds.mock.calls[1][0]).toMatchObject({ starting_after: "re_first" });
  });

  test("unknown refund outcome and missing refund pages suspend eligibility", async () => {
    const fixture = fakeStripe({ refunded: 100 });
    fixture.refunds.mockResolvedValue({ data: [refund({ status: "pending" })], has_more: false });
    const evidence = await readInvoiceCash({ stripe: fixture.stripe, invoice: invoice() });
    expect(evidence.cashPaidMinor).toBe(1000);
    expect(evidence.reviewReasons).toContain("refund_pending");
    expect(evidence.reviewReasons).toContain("refund_history_incomplete");
  });

  test("dispute IDs accompany the review state", async () => {
    const fixture = fakeStripe({ disputed: true });
    const evidence = await readInvoiceCash({ stripe: fixture.stripe, invoice: invoice() });
    expect(evidence).toMatchObject({ disputed: true, disputeIds: ["dp_fixture"] });
  });

  test("free Checkout has no cash receipt while paid Checkout without one is unknown", async () => {
    const fixture = fakeStripe();
    const free = await readCheckoutCash({ stripe: fixture.stripe, session: stripeCheckoutSession({ payment_status: "no_payment_required", payment_intent: null }) });
    expect(free).toMatchObject({ cashPaidMinor: 0, refundedMinor: 0, reviewReasons: [] });
    const missing = await readCheckoutCash({ stripe: fixture.stripe, session: stripeCheckoutSession({ payment_status: "paid", payment_intent: null }) });
    expect(missing.cashPaidMinor).toBeNull();
    expect(missing.reviewReasons).toContain("cash_payment_missing");
  });
});

function fakeStripe({ allocation = 1000, refunded = 0, disputed = false, paymentType = "payment_intent" }: {
  allocation?: number; refunded?: number; disputed?: boolean; paymentType?: string;
} = {}) {
  const charge = { id: "ch_fixture", currency: "usd", customer: "cus_fixture", livemode: false, paid: true, status: "succeeded", amount_captured: 1000, amount_refunded: refunded, disputed };
  const refunds = vi.fn().mockResolvedValue({ data: [], has_more: false });
  const stripe = new Stripe("sk_test_fixture");
  Object.assign(stripe, { invoicePayments: { list: vi.fn().mockResolvedValue({ data: [{ id: "inpay_fixture", invoice: "in_fixture", currency: "usd",
    status: "paid", livemode: false, amount_paid: allocation, payment: { type: paymentType, payment_intent: "pi_fixture" } }], has_more: false }) },
  paymentIntents: { retrieve: vi.fn().mockResolvedValue({ status: "succeeded", latest_charge: charge }) },
  refunds: { list: refunds }, disputes: { list: vi.fn().mockResolvedValue({ data: [{ id: "dp_fixture" }], has_more: false }) } });
  return { stripe, refunds };
}

function invoice(): Stripe.Invoice {
  return stripeInvoice();
}

function refund(overrides: Partial<Stripe.Refund> = {}): Stripe.Refund {
  return { id: "re_fixture", charge: "ch_fixture", currency: "usd", amount: 100, created: 100, status: "succeeded", ...overrides } as Stripe.Refund;
}

function nativePurchase(): Purchase {
  const now = Date.now();
  const scope = { provider: "stripe", accountId: "acct_fixture", mode: "test" } as const;
  return { id: "purchase_fixture", target: { workspaceId: "workspace_fixture" }, productRef: { id: "product_fixture", revision: 1 },
    binding: { ...scope, productRef: { id: "product_fixture", revision: 1 }, productId: "prod_fixture", priceId: "price_fixture",
      verifiedPrice: { currency: "usd", amountMinor: 1000 } }, quantity: 1, actorId: "buyer_fixture", requestKey: "request_fixture", createdAt: now,
    status: "pending", checkoutSessionId: null, checkoutUrl: null, customerId: "cus_fixture", subscriptionId: null, subscriptionItemId: null, cancelAt: null,
    discountSnapshot: { ...scope, campaignId: "campaign_fixture", campaignRevision: 1, ruleKey: "rule_fixture", resourceId: "resource_fixture",
      actorId: "buyer_fixture", campaignClaimLimit: 100, userClaimLimit: 1,
      couponId: "coupon_fixture", promotionCodeId: "promo_fixture", productRef: { id: "product_fixture", revision: 1 }, productId: "prod_fixture", priceId: "price_fixture",
      interval: null, quantity: 1, currency: "usd", baseAmountMinor: 1000, expectedDiscountMinor: 200, expectedTotalMinor: 800,
      admittedAt: now, createBefore: now + 3_600_000 } };
}

function adapterFixture({ nativePurchase: hasNativePurchase = false, extraLine = false, interval = "month", intervalCount = 1,
  checkoutSessions = [], hasMoreCheckoutSessions = false }: {
  nativePurchase?: boolean; extraLine?: boolean; interval?: string; intervalCount?: number;
  checkoutSessions?: Stripe.Checkout.Session[]; hasMoreCheckoutSessions?: boolean;
} = {}) {
  const fixture = fakeStripe();
  const purchase = nativePurchase();
  const runtime = createTestBillingRuntime({ now: 200_000, resolveLegacyProduct: native.mapLegacy, repo: { providerFacts: {
    findPurchase: async () => hasNativePurchase ? { ...purchase, requestPayload: "{}", reason: "checkout", updatedAt: purchase.createdAt,
      providerScope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } } : null,
    findOwnerTeam: async () => ({ id: "workspace_fixture", personalOwnerId: "buyer_fixture", stripeCustomerId: "cus_fixture" }),
    listAdmissions: async () => [],
  } } });
  native.persist.mockReset().mockResolvedValue(undefined);
  native.mapLegacy.mockReset().mockReturnValue({ id: "legacy_product_fixture", revision: 3 });
  const line = { id: "il_fixture", subtotal: extraLine ? 500 : 1000, amount: extraLine ? 500 : 1000, currency: "usd", quantity: 1,
    quantity_decimal: "1", taxes: [], discounts: [], discount_amounts: [], pretax_credit_amounts: [], parent: null,
    pricing: { price_details: { product: "prod_fixture", price: "price_fixture" } } };
  const invoice = stripeInvoice();
  Object.assign(fixture.stripe, { invoices: { retrieve: vi.fn().mockResolvedValue(invoice),
    listLineItems: vi.fn().mockResolvedValue({ data: extraLine ? [line, { ...line, id: "il_extra" }] : [line], has_more: false }) },
    prices: { retrieve: async () => ({ id: "price_fixture", product: "prod_fixture", currency: "usd", livemode: false, recurring: { interval, interval_count: intervalCount } }) },
    checkout: { sessions: { list: async () => ({ data: checkoutSessions, has_more: hasMoreCheckoutSessions }) } } });
  return { stripe: fixture.stripe, invoice, runtime };
}

const projection = {
  projectStripeCheckoutStart: vi.fn(), projectStripeCheckout: vi.fn(), projectStripeInvoice: vi.fn(),
  projectStripeRefunds: vi.fn(), projectStripeSubscriptionEnd: vi.fn(),
};
