import { expect, test, vi } from "vitest";
import Stripe from "stripe";
import { createLegacyCheckoutService } from "../legacy";
import { CHECKOUT_PROVIDER_RETRY_HORIZON_MS, selectCheckoutDiscount } from "../policy";
import { checkoutContext, checkoutOffer, NOW } from "./test-fixtures";
import type { CheckoutDiscountAdmission } from "../contracts";

vi.mock("server-only", () => ({}));

test("installed SDK serializes legacy promotion_code and the admitted price/customer with one stable key", async () => {
  const f = fixture();
  vi.spyOn(Date, "now").mockReturnValue(NOW);
  try {
    await f.service.createSubscription({ stripe: f.stripe, admission: f.admission });
    await f.service.createSubscription({ stripe: f.stripe, admission: f.admission });
    expect(f.requests).toHaveLength(2);
    for (const request of f.requests) {
      expect(request.parameters.get("discounts[0][promotion_code]")).toBe("promo_remote");
      expect(request.parameters.has("discounts[0][coupon]")).toBe(false);
      expect(request.parameters.get("items[0][price]")).toBe(f.admission.checkoutContext!.priceId);
      expect(request.parameters.get("customer")).toBe(f.admission.checkoutContext!.customerId);
      expect(request.parameters.get("metadata[teamId]")).toBe(f.admission.checkoutContext!.target.workspaceId);
      expect(request.key).toBe(`team-subscription:${f.admission.admissionId}`);
    }
  } finally {
    vi.restoreAllMocks();
  }
});

test("no-offer checkout still uses pinned provider context; unknown old writes never POST again", async () => {
  const f = fixture();
  f.admission.snapshot = null;
  vi.spyOn(Date, "now").mockReturnValue(NOW);
  try {
    await f.service.createSubscription({ stripe: f.stripe, admission: f.admission });
    expect(f.requests[0].parameters.has("discounts[0][promotion_code]")).toBe(false);
    vi.mocked(Date.now).mockReturnValue(NOW + CHECKOUT_PROVIDER_RETRY_HORIZON_MS);
    await expect(f.service.createSubscription({ stripe: f.stripe, admission: f.admission })).rejects.toMatchObject({ code: "billing_provider_unavailable" });
    expect(f.requests).toHaveLength(1);
  } finally {
    vi.restoreAllMocks();
  }
});

test("scope drift refuses before provider creation", async () => {
  const f = fixture();
  f.admission.checkoutContext!.scope = { ...f.admission.checkoutContext!.scope, accountId: "another-account" };
  vi.spyOn(Date, "now").mockReturnValue(NOW);
  try {
    await expect(f.service.createSubscription({ stripe: f.stripe, admission: f.admission })).rejects.toMatchObject({ code: "billing_binding_conflict" });
    expect(f.requests).toHaveLength(0);
  } finally {
    vi.restoreAllMocks();
  }
});

function fixture() {
  const requests: { parameters: URLSearchParams; key: string | null }[] = [];
  const stripe = new Stripe("sk_test_memory_only", { maxNetworkRetries: 0, httpClient: Stripe.createFetchHttpClient(async (url, init) => {
    const path = new URL(String(url)).pathname;
    if (path === "/v1/account") {
      return new Response(JSON.stringify({ id: "acct_checkout", object: "account" }), { status: 200 });
    }
    requests.push({ parameters: new URLSearchParams(String(init?.body ?? "")), key: new Headers(init?.headers).get("Idempotency-Key") });
    return new Response(JSON.stringify({ id: "sub_same", object: "subscription", status: "incomplete" }), { status: 200 });
  }) });
  const context = { ...checkoutContext(), selection: { code: "SAVE" } };
  const quote = selectCheckoutDiscount({ context, offers: [checkoutOffer({ code: true })], now: NOW });
  if (!quote.ok) {
    throw new Error("fixture_quote_failed");
  }
  const admission: CheckoutDiscountAdmission = { admissionId: "admitted", scopeKey: "scope", requestKey: "request", requestPayload: "parameters",
    checkoutContext: context, snapshot: quote.snapshot, providerObjectId: null, createdAt: NOW };
  const service = createLegacyCheckoutService({
    discounts: { preview: vi.fn(), admit: vi.fn(), getAdmission: vi.fn(), linkProvider: vi.fn() },
    resolveActor: vi.fn(), resolveProduct: vi.fn(),
    billingConfig: () => ({ scopeValid: true, mode: "test", accountId: context.scope.accountId }),
    now: () => Date.now(),
  });
  return { stripe, requests, admission, service };
}
