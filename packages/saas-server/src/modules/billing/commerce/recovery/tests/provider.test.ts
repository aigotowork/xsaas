import Stripe from "stripe";
import { expect, test, vi } from "vitest";
import { checkoutRecoveryStripeReads } from "../provider";
import { readProviderPages } from "../../facts/provider";
import { createCommerceStripeTransport, COMBINED_PRICE_ID } from "../../../../../../../../tests/integration/helpers/promotion-commerce-fixture.ts";
import type { ProductDefinition } from "../../../catalog/contracts";
import { stripeCheckoutSession } from "@xsaas/app/tests/fixtures/stripe-money.ts";

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/modules/billing/stripe.ts", () => ({
  getStripe: () => {
    throw new Error("real_provider_forbidden");
  }
}));
vi.mock("@xsaas/app/config/server.ts", () => ({ getServerConfig: () => ({ billing: { scopeValid: true } }) }));

test("the installed pinned SDK adapter uses only scoped GETs with all statuses and explicit page bounds", async () => {
  const calls: { method: string; url: URL; version: string | null }[] = [];
  const stripe = new Stripe("sk_test_fixture", {
    apiVersion: "2026-08-26.dahlia", httpClient: Stripe.createFetchHttpClient(async (url, init) => {
      calls.push({ method: init?.method ?? "GET", url: new URL(String(url)), version: new Headers(init?.headers).get("Stripe-Version") });
      const value = String(url).includes("/line_items") || new URL(String(url)).pathname === "/v1/checkout/sessions"
        ? { object: "list", data: [], has_more: false, url: new URL(String(url)).pathname } : stripeCheckoutSession();
      return new Response(JSON.stringify(value), { headers: { "Content-Type": "application/json" } });
    })
  });
  const adapter = checkoutRecoveryStripeReads({ stripe, scope: { provider: "stripe", accountId: "acct_original", mode: "test" } });
  await adapter.listSessions({ customerId: "cus_original", cursor: "cs_previous" });
  await adapter.listSessions({ subscriptionId: "sub_original" });
  await adapter.listSessions({ paymentIntentId: "pi_original" });
  await adapter.retrieveSession({ sessionId: "cs_original" });
  await adapter.listLines({ sessionId: "cs_original", cursor: "li_previous" });
  expect(calls.every((call) => call.method === "GET" && call.version === "2026-08-26.dahlia")).toBe(true);
  expect([...calls[0].url.searchParams.entries()].sort()).toEqual([["customer", "cus_original"], ["limit", "100"], ["starting_after", "cs_previous"]]);
  expect(calls[1].url.searchParams.get("subscription")).toBe("sub_original");
  expect(calls[2].url.searchParams.get("payment_intent")).toBe("pi_original");
  expect(calls[4].url.searchParams.get("limit")).toBe("100");
  expect(calls.every((call) => !call.url.searchParams.has("status") && !call.url.searchParams.has("created[gte]"))).toBe(true);
});

test("native pagination does not turn the10page cap or a repeating cursor into absence", async () => {
  let count = 0;
  expect(await readProviderPages({ fetchPage: async () => ({ data: [{ id: `cs_${++count}` }], has_more: true }) }))
    .toMatchObject({ complete: false, data: expect.any(Array) });
  expect(count).toBe(10);
  let repeated = 0;
  expect(await readProviderPages({
    fetchPage: async () => {
      repeated += 1;
      return { data: [{ id: "cs_same" }], has_more: true };
    }
  }))
    .toMatchObject({ complete: false });
  expect(repeated).toBe(2);
});


test("combined provider fixture echoes the original create and exposes only its original line read", async () => {
  const product: ProductDefinition = {
    id: "fixture-original", revision: 1, name: "Original", kind: "subscription", packages: [], meters: [], maximumQuantity: 1,
    price: { amountMinor: 1000, currency: "usd", interval: "month" }
  };
  const f = createCommerceStripeTransport({ product, paidAt: 1_800_000_000_000 });
  f.state.loseCheckoutReply = false;
  const fields = {
    mode: "subscription", customer: f.customerId, client_reference_id: "bp_original", integration_identifier: "billing_bp_original",
    ui_mode: "hosted_page", success_url: "https://app.invalid/original", cancel_url: "https://app.invalid/original",
    "line_items[0][price]": COMBINED_PRICE_ID, "line_items[0][quantity]": "1", "discounts[0][coupon]": "coupon_original", expires_at: "1800003600"
  };
  const request = { method: "POST", headers: { "Idempotency-Key": "original-create-key" }, body: new URLSearchParams(fields) };
  const created: unknown = await (await f.fetch("https://api.stripe.com/v1/checkout/sessions", request)).json();
  expect(created).toMatchObject({
    client_reference_id: fields.client_reference_id, integration_identifier: fields.integration_identifier,
    ui_mode: fields.ui_mode, success_url: fields.success_url, cancel_url: fields.cancel_url, currency: product.price.currency,
    expires_at: Number(fields.expires_at), discounts: [{ coupon: "coupon_original", promotion_code: null }]
  });
  const replay: unknown = await (await f.fetch("https://api.stripe.com/v1/checkout/sessions", { ...request, body: new URLSearchParams({ ...fields, success_url: "https://app.invalid/changed" }) })).json();
  expect(replay).toEqual(created);
  const lines: unknown = await (await f.fetch("https://api.stripe.com/v1/checkout/sessions/cs_pb_combined/line_items")).json();
  expect(lines).toMatchObject({ has_more: false, data: [{ quantity: 1, price: { id: COMBINED_PRICE_ID, currency: product.price.currency, unit_amount: product.price.amountMinor } }] });
});

test("combined provider fixture keeps missing creation fields and foreign Price unknown", async () => {
  const product: ProductDefinition = {
    id: "fixture-original", revision: 1, name: "Original", kind: "subscription", packages: [], meters: [], maximumQuantity: 1,
    price: { amountMinor: 1000, currency: "usd", interval: "month" }
  };
  const f = createCommerceStripeTransport({ product, paidAt: 1_800_000_000_000 });
  f.state.loseCheckoutReply = false;
  const created: unknown = await (await f.fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST", headers: { "Idempotency-Key": "partial-create-key" },
    body: new URLSearchParams({ customer: f.customerId, client_reference_id: "bp_partial", "line_items[0][price]": "price_foreign", "discounts[0][promotion_code]": "promo_missing" })
  })).json();
  expect(created).toMatchObject({
    mode: null, integration_identifier: null, ui_mode: null, success_url: null, cancel_url: null,
    currency: null, expires_at: null, discounts: [{ coupon: null, promotion_code: "promo_missing" }]
  });
  const lines: unknown = await (await f.fetch("https://api.stripe.com/v1/checkout/sessions/cs_pb_combined/line_items")).json();
  expect(lines).toMatchObject({ data: [{ quantity: null, price: null }] });
});

test("combined provider fixture keeps selected PromotionCode parent on the Code without inventing a Session Coupon", async () => {
  const product: ProductDefinition = {
    id: "fixture-original", revision: 1, name: "Original", kind: "subscription", packages: [], meters: [], maximumQuantity: 1,
    price: { amountMinor: 1000, currency: "usd", interval: "month" }
  };
  const f = createCommerceStripeTransport({ product, paidAt: 1_800_000_000_000 });
  f.state.loseCheckoutReply = false;
  const stripe = new Stripe("sk_test_fixture", {
    apiVersion: "2026-08-26.dahlia",
    httpClient: Stripe.createFetchHttpClient(f.fetch), maxNetworkRetries: 0
  });
  const code = await stripe.promotionCodes.create({
    code: "ORIGINAL", promotion: { type: "coupon", coupon: "coupon_original" },
    metadata: { promotion_operation_id: "original-code-operation", promotion_revision_id: "original-revision" }
  });
  const session = await stripe.checkout.sessions.create({
    mode: "subscription", customer: f.customerId,
    client_reference_id: "bp_original", integration_identifier: "billing_bp_original", ui_mode: "hosted_page",
    success_url: "https://app.invalid/original", cancel_url: "https://app.invalid/original",
    line_items: [{ price: COMBINED_PRICE_ID, quantity: 1 }], discounts: [{ promotion_code: code.id }], expires_at: 1_800_003_600,
  }, { idempotencyKey: "original-selected-code" });
  expect(session.discounts).toEqual([{ coupon: null, promotion_code: code.id }]);
  expect((await stripe.promotionCodes.retrieve(code.id)).promotion).toEqual({ type: "coupon", coupon: "coupon_original" });
});
