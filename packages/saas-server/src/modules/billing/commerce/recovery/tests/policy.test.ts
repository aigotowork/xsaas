import { expect, test, vi } from "vitest";
import type Stripe from "stripe";
import type { Purchase } from "../../contracts";
import { proveOriginalCheckout } from "../policy";
import { stripeCheckoutDiscount } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { checkoutOriginalLine, checkoutOriginalInvoiceLine } from "@xsaas/app/tests/fixtures/checkout-operations.ts";
import { stripeCheckoutSession, stripeInvoice } from "@xsaas/app/tests/fixtures/stripe-money.ts";

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/modules/billing/stripe.ts", () => ({
  getStripe: () => {
    throw new Error("real_provider_forbidden");
  }
}));
vi.mock("@xsaas/saas-server/modules/billing/subscriptions/service.ts", () => ({ ensureStripeCustomer: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/analytics/producers/commerce/producer.ts", () => ({ bindCommerceContext: vi.fn(), recordCommerceCheckout: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/orders/runtime.ts", () => ({ readPurchaseOrderFacts: vi.fn() }));

const RETURN_URL = "https://app.invalid/original";
function fixture() {
  const ref = { id: "original", revision: 1 };
  const purchase: Purchase = {
    id: "bp_original", target: { workspaceId: "original-workspace" }, productRef: ref,
    binding: {
      provider: "stripe", accountId: "acct_original", mode: "test", productRef: ref, productId: "prod_original", priceId: "price_original",
      verifiedPrice: { currency: "usd", amountMinor: 500 }
    }, quantity: 2, actorId: "buyer", requestKey: "original-key", createdAt: 1_800_000_000_000,
    status: "pending", checkoutSessionId: null, checkoutUrl: null, customerId: "cus_original", subscriptionId: null, subscriptionItemId: null, cancelAt: null
  };
  const session = stripeCheckoutSession({
    id: "cs_original", client_reference_id: purchase.id, integration_identifier: `billing_${purchase.id}`,
    mode: "payment", ui_mode: "hosted_page", status: "open", payment_status: "unpaid", url: "https://checkout.invalid/original",
    customer: purchase.customerId, subscription: null, invoice: null, success_url: RETURN_URL, cancel_url: RETURN_URL
  });
  return { purchase, session, returnUrl: RETURN_URL, lines: { data: [checkoutOriginalLine(purchase)], complete: true } };
}

test.each([
  { status: "open", payment_status: "unpaid" }, { status: "complete", payment_status: "unpaid" },
  { status: "complete", payment_status: "paid" }, { status: "complete", payment_status: "no_payment_required" },
  { status: "expired", payment_status: "unpaid" },
] as const)("proves original $status/$payment_status identity without assigning a financial status", (state) => {
  const f = fixture();
  Object.assign(f.session, state, { url: state.status === "open" ? f.session.url : null, amount_total: 437, amount_subtotal: 500 });
  const proof = proveOriginalCheckout(f);
  expect(proof.observation).toMatchObject({ identity: "verified", status: state.status, paymentStatus: state.payment_status, reasons: [] });
  expect(proof.link).toMatchObject({ sessionId: f.session.id, subscriptionId: null, subscriptionItemId: null });
  expect(f.purchase.status).toBe("pending");
});

test.each<Partial<Stripe.Checkout.Session>>([
  { client_reference_id: "bp_other" }, { integration_identifier: "billing_other" }, { livemode: true },
  { mode: "subscription" }, { ui_mode: "embedded_page" }, { recovered_from: "cs_parent" }, { payment_link: "plink_other" },
  { customer: "cus_other" }, { success_url: "https://app.invalid/other" }, { cancel_url: "https://app.invalid/other" },
  { discounts: [{ coupon: "coupon_unexpected", promotion_code: null }] }, { currency: "eur" },
])("refuses mismatched original identity %#", (override) => {
  const f = fixture();
  Object.assign(f.session, override);
  expect(proveOriginalCheckout(f)).toMatchObject({ observation: { identity: "mismatch" }, link: null });
});

test.each(["status", "payment_status"] as const)("preserves unknown future %s as incomplete", (field) => {
  const f = fixture();
  f.session[field] = "future_state";
  expect(proveOriginalCheckout(f)).toMatchObject({ observation: { identity: "incomplete", reasons: ["session_state_unknown"] }, link: null });
});

test("a truncated or extra line population cannot establish the original purchase", () => {
  const f = fixture();
  f.lines.complete = false;
  expect(proveOriginalCheckout(f).link).toBeNull();
  f.lines.complete = true;
  f.lines.data.push({ ...f.lines.data[0], id: "li_extra" });
  expect(proveOriginalCheckout(f)).toMatchObject({ observation: { reasons: ["session_lines_mismatch"] }, link: null });
});

test("open subscription future links may be null; complete uses the original invoice and item", () => {
  const f = fixture();
  f.purchase.binding.verifiedPrice.interval = "month";
  f.session.mode = "subscription";
  f.lines.data = [checkoutOriginalLine(f.purchase)];
  expect(proveOriginalCheckout(f).link).toMatchObject({ subscriptionId: null, subscriptionItemId: null });
  f.session.status = "complete";
  f.session.subscription = "sub_original";
  f.session.invoice = "in_original";
  expect(proveOriginalCheckout(f).link).toBeNull();
  const invoice = {
    value: stripeInvoice({
      id: "in_original", customer: f.purchase.customerId,
      parent: { type: "subscription_details", quote_details: null, subscription_details: { subscription: "sub_original", metadata: {} } }
    }),
    lines: [checkoutOriginalInvoiceLine({ purchase: f.purchase })], complete: true
  };
  expect(proveOriginalCheckout({ ...f, invoice }).link).toMatchObject({ subscriptionId: "sub_original", subscriptionItemId: "si_original" });
  invoice.value.id = "in_latest_renewal";
  expect(proveOriginalCheckout({ ...f, invoice })).toMatchObject({ observation: { reasons: ["session_invoice_mismatch"] }, link: null });
});


test.each(["matching", "coupon", "promotion_code", "extra"])("original Coupon/PromotionCode identity: %s", (kind) => {
  const f = discountedFixture("promotion_code");
  if (kind === "coupon") {
    f.session.discounts![0].coupon = "coupon_other";
  }
  if (kind === "promotion_code") {
    f.session.discounts![0].promotion_code = "promo_other";
  }
  if (kind === "extra") {
    f.session.discounts!.push({ coupon: "coupon_extra", promotion_code: null });
  }
  const saved = structuredClone(f.purchase.discountSnapshot);
  expect(proveOriginalCheckout(f).observation.identity).toBe(kind === "matching" ? "verified" : "mismatch");
  expect(f.purchase.discountSnapshot).toEqual(saved);
});

const originalDiscountStates = (["none", "coupon", "promotion_code"] as const).flatMap((discount) =>
  (["open", "complete"] as const).flatMap((status) => [false, true].map((linked) => ({ discount, status, linked }))));

test.each(originalDiscountStates)("proves selected $discount/$status with original link=$linked and nullable unselected field", ({ discount, status, linked }) => {
  const f = discount === "none" ? fixture() : discountedFixture(discount);
  f.session.status = status;
  f.session.payment_status = status === "complete" ? "paid" : "unpaid";
  f.session.url = status === "open" ? f.session.url : null;
  if (linked) {
    f.purchase.checkoutSessionId = f.session.id;
  }
  expect(stripeCheckoutDiscount(f.purchase.discountSnapshot)).toEqual(discount === "promotion_code"
    ? { promotion_code: "promo_original" } : discount === "coupon" ? { coupon: "coupon_original" } : null);
  const saved = structuredClone(f.purchase);
  const proof = proveOriginalCheckout(f);
  expect(proof.observation).toMatchObject({
    identity: "verified", reasons: [], status,
    paymentStatus: status === "complete" ? "paid" : "unpaid"
  });
  expect(proof.link).toEqual({
    sessionId: f.session.id, url: f.session.url, customerId: f.purchase.customerId,
    subscriptionId: null, subscriptionItemId: null
  });
  expect(f.purchase).toEqual(saved);
  expect(f.purchase.status).toBe("pending");
});

function discountedFixture(kind: "coupon" | "promotion_code") {
  const f = fixture();
  f.purchase.quantity = 1;
  f.lines.data = [checkoutOriginalLine(f.purchase)];
  const snapshot: NonNullable<Purchase["discountSnapshot"]> = {
    provider: "stripe", accountId: f.purchase.binding.accountId, mode: "test", campaignId: "campaign_original", campaignRevision: 1,
    ruleKey: "discount", actorId: f.purchase.actorId, campaignClaimLimit: 10, userClaimLimit: 1, resourceId: "resource_original",
    couponId: "coupon_original", promotionCodeId: kind === "promotion_code" ? "promo_original" : null,
    productRef: f.purchase.productRef, productId: f.purchase.binding.productId,
    priceId: f.purchase.binding.priceId, interval: null, quantity: f.purchase.quantity, currency: "usd", baseAmountMinor: 500,
    expectedDiscountMinor: 62, expectedTotalMinor: 438, admittedAt: f.purchase.createdAt, createBefore: f.purchase.createdAt + 3600000
  };
  f.purchase.discountSnapshot = snapshot;
  f.session.expires_at = Math.floor(snapshot.createBefore / 1000);
  f.session.discounts = [{ coupon: kind === "coupon" ? snapshot.couponId : null, promotion_code: snapshot.promotionCodeId }];
  f.session.amount_subtotal = 500;
  f.session.amount_total = 437;
  f.session.total_details = { amount_discount: 63, amount_shipping: 0, amount_tax: 0 };
  return { ...f, snapshot };
}

test.each<{ kind: "coupon" | "promotion_code"; discounts: NonNullable<Stripe.Checkout.Session["discounts"]> }>([
  { kind: "coupon", discounts: [] },
  { kind: "coupon", discounts: [{ coupon: null, promotion_code: null }] },
  { kind: "coupon", discounts: [{ coupon: "coupon_other", promotion_code: null }] },
  { kind: "coupon", discounts: [{ coupon: null, promotion_code: "promo_original" }] },
  { kind: "coupon", discounts: [{ coupon: "coupon_original", promotion_code: "promo_original" }] },
  { kind: "promotion_code", discounts: [] },
  { kind: "promotion_code", discounts: [{ coupon: null, promotion_code: null }] },
  { kind: "promotion_code", discounts: [{ coupon: "coupon_original", promotion_code: null }] },
  { kind: "promotion_code", discounts: [{ coupon: null, promotion_code: "promo_other" }] },
  { kind: "promotion_code", discounts: [{ coupon: "coupon_other", promotion_code: "promo_original" }] },
])("still refuses missing, substituted or unexpected original $kind identity %#", ({ kind, discounts }) => {
  const f = discountedFixture(kind);
  f.session.discounts = discounts;
  expect(proveOriginalCheckout(f)).toMatchObject({ observation: { identity: "mismatch", reasons: ["session_discount_mismatch"] }, link: null });
});

test("an observed parent Coupon must match the original selected Code's retained parent", () => {
  const f = discountedFixture("promotion_code");
  f.session.discounts = [{ coupon: f.snapshot.couponId, promotion_code: f.snapshot.promotionCodeId }];
  expect(proveOriginalCheckout(f).observation.identity).toBe("verified");
  f.session.discounts[0].coupon = "coupon_other";
  expect(proveOriginalCheckout(f)).toMatchObject({ observation: { identity: "mismatch", reasons: ["session_discount_mismatch"] }, link: null });
});

test.each(["coupon", "promotion_code"] as const)("keeps exact original %s expiry after completion as well as before payment", (kind) => {
  const f = discountedFixture(kind);
  for (const status of ["open", "complete"] as const) {
    f.session.status = status;
    f.session.payment_status = status === "complete" ? "paid" : "unpaid";
    for (const delta of [-1, 1]) {
      f.session.expires_at = Math.floor(f.snapshot.createBefore / 1000) + delta;
      expect(proveOriginalCheckout(f)).toMatchObject({ observation: { identity: "mismatch", reasons: ["session_discount_mismatch"] }, link: null });
    }
  }
});

test.each(originalDiscountStates.filter(({ linked }) => linked))("$discount/$status cannot replace a different persisted original Session", ({ discount, status }) => {
  const f = discount === "none" ? fixture() : discountedFixture(discount);
  f.session.status = status;
  f.session.payment_status = status === "complete" ? "paid" : "unpaid";
  f.purchase.checkoutSessionId = "cs_original_saved_elsewhere";
  const saved = structuredClone(f.purchase);
  expect(proveOriginalCheckout(f)).toMatchObject({ observation: { identity: "mismatch", reasons: ["session_links_mismatch"] }, link: null });
  expect(f.purchase).toEqual(saved);
});
