/** @aiPurpose Exercise the installed Stripe SDK serialization with an in-memory HTTP transport. */
import { expect, test, vi } from "vitest";
import Stripe from "stripe";
import { createStripeDiscountResourcesProvider } from "./stripe";
import { createDiscountResourcesService } from "./service";
import type { DiscountResource } from "./contracts";
import type { DiscountResourcesRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { discountResourceMatches, normalizeDiscountResourceTerms } from "./policy";

import { loadDiscountResourcesContext } from "./context";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import type { PaymentBinding } from "@xsaas/saas-server/modules/billing/commerce/index.ts";

vi.mock("server-only", () => ({}));

test("installed SDK emits current promotion shape, code restrictions and persisted idempotency key", async () => {
  const f = sdkFixture();
  const provider = await createStripeDiscountResourcesProvider({ stripe: f.stripe });
  expect(provider.scope).toEqual({ provider: "stripe", accountId: "acct_adapter", mode: "test" });
  const resource = codeResource();
  const created = await provider.create({ resource });
  expect(created.terms).toMatchObject({ kind: "promotion_code", couponId: "coupon_parent", minimumAmountMinor: 1200, customerId: "cus_allowed" });
  const post = f.requests.find((request) => request.method === "POST")!;
  expect(post.path).toBe("/v1/promotion_codes");
  expect(post.parameters.get("promotion[type]")).toBe("coupon");
  expect(post.parameters.get("promotion[coupon]")).toBe("coupon_parent");
  expect(post.parameters.get("restrictions[first_time_transaction]")).toBe("true");
  expect(post.parameters.get("restrictions[minimum_amount]")).toBe("1200");
  expect(post.parameters.get("metadata[promotion_operation_id]")).toBe(resource.operationId);
  expect(post.idempotencyKey).toBe(resource.providerIdempotencyKey);
  expect(post.parameters.has("coupon")).toBe(false);
});

test("Coupon create fixes its provider ID and serializes basis points and product scope", async () => {
  const f = sdkFixture();
  const provider = await createStripeDiscountResourcesProvider({ stripe: f.stripe });
  const resource = couponResource();
  const result = await provider.create({ resource });
  expect(result.terms).toMatchObject({ discount: { kind: "percent", basisPoints: 1250 }, productIds: ["prod_allowed"] });
  const post = f.requests.find((request) => request.method === "POST")!;
  expect(post.parameters.get("id")).toBe(`promotion_${resource.operationId}`);
  expect(post.parameters.get("percent_off")).toBe("12.5");
  expect(post.parameters.get("applies_to[products][0]")).toBe("prod_allowed");
  expect(post.idempotencyKey).toBe(resource.providerIdempotencyKey);
  expect(post.parameters.has("expand[0]")).toBe(false);
  await provider.find({ resource });
  expect(f.requests.at(-1)!.path).toBe(`/v1/coupons/promotion_${resource.operationId}`);
  expect([...f.requests.at(-1)!.query.entries()]).toEqual([["expand[0]", "applies_to"], ["expand[1]", "currency_options"]]);
});

test.each(["coupon", "promotion_code"] as const)("P4 SDK serializes exact %s cap/deadline and reads its own counter and ownership", async (kind) => {
  const f = sdkFixture();
  const deadline = 1_800_000_010_000;
  f.state.couponMaxRedemptions = 2;
  f.state.couponRedeemBy = deadline / 1000 + 20;
  f.state.codeMaxRedemptions = 1;
  f.state.codeExpiresAt = deadline / 1000;
  f.state.couponTimesRedeemed = 1;
  const provider = await createStripeDiscountResourcesProvider({ stripe: f.stripe });
  const resource = kind === "coupon" ? couponResource() : codeResource();
  resource.specification.terms.maxRedemptions = kind === "coupon" ? 2 : 1;
  if (resource.specification.terms.kind === "coupon") {
    resource.specification.terms.redeemBy = deadline + 20_000;
  } else {
    resource.specification.terms.expiresAt = deadline;
  }
  const canonicalTerms = normalizeDiscountResourceTerms(resource.specification.terms);
  if (!canonicalTerms) {
    throw new Error("prepared_resource_terms_required");
  }
  resource.specification.terms = canonicalTerms;
  const created = await provider.create({ resource });
  expect(discountResourceMatches({ resource, snapshot: created })).toBe(true);
  expect(created).toMatchObject({ scope: provider.scope, operationId: resource.operationId, revisionId: resource.revisionId,
    timesRedeemed: kind === "coupon" ? 1 : 0, terms: { maxRedemptions: kind === "coupon" ? 2 : 1 } });
  const posts = f.requests.filter((request) => request.method === "POST");
  expect(posts).toHaveLength(1);
  expect(posts[0].idempotencyKey).toBe(resource.providerIdempotencyKey);
  expect(posts[0].parameters.get("max_redemptions")).toBe(kind === "coupon" ? "2" : "1");
  expect(posts[0].parameters.get(kind === "coupon" ? "redeem_by" : "expires_at")).toBe(String(kind === "coupon" ? deadline / 1000 + 20 : deadline / 1000));
  if (kind === "coupon") {
    expect(created).toMatchObject({ objectId: `promotion_${resource.operationId}`, terms: { redeemBy: deadline + 20_000 } });
    expect(posts[0].path).toBe("/v1/coupons");
    expect(posts[0].parameters.get("id")).toBe(created.objectId);
    expect(posts[0].parameters.has("expires_at")).toBe(false);
  } else {
    expect(created).toMatchObject({ objectId: "promo_object", terms: { couponId: resource.specification.couponId, expiresAt: deadline } });
    expect(posts[0].path).toBe("/v1/promotion_codes");
    expect(posts[0].parameters.get("promotion[coupon]")).toBe(resource.specification.couponId);
    expect(posts[0].parameters.has("redeem_by")).toBe(false);
  }
  const observed = await provider.retrieve({ kind, objectId: created.objectId });
  expect(observed).toEqual(created);
  expect(f.requests.filter((request) => request.method === "POST")).toHaveLength(1);
});

test.each([{ productIds: ["prod_allowed"] }, { productIds: [] }])("Coupon reads explicitly observe product restrictions $productIds", async ({ productIds }) => {
  const f = sdkFixture();
  f.state.couponProducts = productIds;
  const provider = await createStripeDiscountResourcesProvider({ stripe: f.stripe });
  const snapshot = await provider.retrieve({ kind: "coupon", objectId: "coupon_observed" });
  expect(snapshot).toMatchObject({ objectId: "coupon_observed", terms: { productIds } });
  expect([...f.requests.at(-1)!.query.entries()]).toEqual([["expand[0]", "applies_to"], ["expand[1]", "currency_options"]]);
});

test("Coupon reads reject independently expanded unsupported currency rules", async () => {
  const f = sdkFixture();
  f.state.extraCurrency = true;
  const provider = await createStripeDiscountResourcesProvider({ stripe: f.stripe });
  await expect(provider.retrieve({ kind: "coupon", objectId: "coupon_multicurrency" })).rejects.toMatchObject({ code: "rules_mismatch" });
});

test("failed Coupon verification after creation never returns an unexpanded ready projection", async () => {
  const f = sdkFixture();
  f.state.couponReadFailure = true;
  const provider = await createStripeDiscountResourcesProvider({ stripe: f.stripe });
  const resource = couponResource();
  await expect(provider.create({ resource })).rejects.toMatchObject({ type: "StripeAPIError" });
  const posts = f.requests.filter((request) => request.method === "POST");
  expect(posts).toHaveLength(1);
  expect(posts[0].parameters.get("id")).toBe(`promotion_${resource.operationId}`);
  expect(posts[0].idempotencyKey).toBe(resource.providerIdempotencyKey);
});

test("lost expanded Coupon read recovers the committed object with the original operation and key", async () => {
  const f = sdkFixture();
  f.state.couponExists = false;
  f.state.couponReadFailure = true;
  const provider = await createStripeDiscountResourcesProvider({ stripe: f.stripe });
  let row: DiscountResource | null = null;
  const store: DiscountResourcesRepo = {
    async insert({ resource }) {
      row = structuredClone(resource);
      return structuredClone(row);
    },
    async get() {
      return structuredClone(row);
    },
    async getByRequest() {
      return structuredClone(row);
    },
    async list() {
      return { items: row ? [structuredClone(row)] : [], nextCursor: null };
    },
    async replace({ resource, expectedVersion }) {
      if (row?.version !== expectedVersion) {
        return false;
      }
      row = structuredClone(resource);
      return true;
    },
  };
  const resource = couponResource();
  const service = createDiscountResourcesService({ repo: store, provider, now: () => resource.createdAt, newId: () => resource.operationId });
  const failed = await service.create({ scope: provider.scope, requestKey: resource.requestKey, revisionId: resource.revisionId, terms: resource.specification.terms });
  expect(failed).toMatchObject({ ok: true, value: { status: "unknown", lastError: "provider_unavailable", providerObjectId: null,
    providerSnapshot: null, operationId: resource.operationId, firstAttemptAt: resource.createdAt } });
  if (!failed.ok) {
    throw new Error("coupon_operation_receipt_missing");
  }
  const original = failed.value;
  f.state.couponReadFailure = false;
  const recovered = await service.recover({ operationId: original.operationId });
  expect(recovered).toMatchObject({ ok: true, value: { status: "ready", lastError: null, operationId: original.operationId,
    providerIdempotencyKey: original.providerIdempotencyKey, providerObjectId: `promotion_${original.operationId}`,
    firstAttemptAt: original.firstAttemptAt, providerSnapshot: { terms: original.specification.terms } } });
  const posts = f.requests.filter((request) => request.method === "POST");
  expect(posts).toHaveLength(1);
  expect(posts[0].idempotencyKey).toBe(original.providerIdempotencyKey);
});

test("code disable uses active=false and a stable independent operation key", async () => {
  const f = sdkFixture();
  const provider = await createStripeDiscountResourcesProvider({ stripe: f.stripe });
  const resource = { ...codeResource(), providerObjectId: "promo_object", desiredState: "disabled" as const };
  await provider.disable({ resource });
  const post = f.requests.find((request) => request.method === "POST")!;
  expect(post.path).toBe("/v1/promotion_codes/promo_object");
  expect(post.parameters.get("active")).toBe("false");
  expect(post.idempotencyKey).toBe(`promotion-resource:${resource.operationId}:disable`);
});

test("reconciliation includes inactive codes and returns incomplete after its bounded pages", async () => {
  const f = sdkFixture();
  f.state.hasMore = true;
  const provider = await createStripeDiscountResourcesProvider({ stripe: f.stripe });
  const found = await provider.find({ resource: codeResource() });
  expect(found.complete).toBe(false);
  const lists = f.requests.filter((request) => request.path === "/v1/promotion_codes");
  expect(lists).toHaveLength(10);
  expect(lists.every((request) => !request.query.has("active"))).toBe(true);
  expect(lists[0].query.get("code")).toBe("WELCOME");
  expect(lists[1].query.get("starting_after")).toBe("promo_object");
});

test("response mode is preserved so the service can detect mismatches; unsupported extra currencies fail closed", async () => {
  const f = sdkFixture();
  const provider = await createStripeDiscountResourcesProvider({ stripe: f.stripe });
  f.state.liveObject = true;
  expect((await provider.retrieve({ kind: "promotion_code", objectId: "promo_object" }))!.scope.mode).toBe("live");
  f.state.extraCurrency = true;
  await expect(provider.retrieve({ kind: "promotion_code", objectId: "promo_object" })).rejects.toMatchObject({ code: "rules_mismatch" });
});

test("missing resource differs from a permission failure", async () => {
  const f = sdkFixture();
  const provider = await createStripeDiscountResourcesProvider({ stripe: f.stripe });
  f.state.failure = 404;
  expect(await provider.retrieve({ kind: "coupon", objectId: "missing" })).toBeNull();
  f.state.failure = 403;
  await expect(provider.retrieve({ kind: "coupon", objectId: "forbidden" })).rejects.toMatchObject({ type: "StripePermissionError" });
});

test("context uses authenticated scope, native Coupon filters/cursor and catalog binding labels", async () => {
  const f = contextFixture();
  const binding: PaymentBinding = { ...f.scope, productRef: { id: f.product.id, revision: f.product.revision },
    productId: "prod_bound", priceId: "price_bound", verifiedPrice: f.product.price };
  const context = await f.load({ bindings: [binding], couponCursor: "older-coupon", couponLimit: 2 });
  expect(f.list).toHaveBeenCalledWith({ scope: f.scope, status: "ready", desiredState: "enabled", kind: "coupon", page: { limit: 2, cursor: "older-coupon" } });
  expect(context.scope).toEqual(f.scope);
  expect(context.coupons.nextCursor).toBe("more-coupons");
  expect(context.coupons.items[0]).toMatchObject({ operationId: "operation", label: "12.5%", providerObjectId: "coupon_ready" });
  expect(context.products).toEqual([{ label: f.product.name, productId: "prod_bound", priceId: "price_bound", productRef: binding.productRef,
    currency: f.product.price.currency, amountMinor: f.product.price.amountMinor, interval: "month", source: "binding" }]);
  expect(f.sdk.requests).toHaveLength(2);
});

test("empty native bindings still expose configured legacy products from observed Stripe prices", async () => {
  const f = contextFixture();
  const context = await f.load({ configuredPriceIds: ["price_legacy", "price_legacy", ""] });
  expect(context.products).toEqual([{ label: f.product.name, productId: "prod_legacy", priceId: "price_legacy",
    productRef: { id: f.product.id, revision: f.product.revision }, currency: "usd", amountMinor: 1200, interval: "month", source: "legacy" }]);
  expect(f.resolve).toHaveBeenCalledWith({ priceId: "price_legacy", interval: "month" });
  expect(f.sdk.requests.filter((request) => request.path.startsWith("/v1/prices/"))).toHaveLength(1);
  expect(context.productsComplete).toBe(true);
  expect(context.warnings).toEqual([]);
});

test.each([
  { currency: "jpy", amountMinor: 1234, major: 1234 },
  { currency: "kwd", amountMinor: 1234, major: 1.234 },
  { currency: "isk", amountMinor: 500, major: 5 },
  { currency: "ugx", amountMinor: 500, major: 5 },
  { currency: "huf", amountMinor: 1045, major: 10.45 },
])("context labels $currency coupons using charge units while retaining the English DTO locale", async ({ currency, amountMinor, major }) => {
  const f = contextFixture();
  const terms = f.coupon.specification.terms;
  if (terms.kind !== "coupon") {
    throw new Error("coupon_fixture_required");
  }
  terms.discount = { kind: "amount", currency, amountMinor };
  const context = await f.load();
  expect(context.coupons.items[0].label).toBe(new Intl.NumberFormat("en", {
    style: "currency", currency: currency.toUpperCase(), currencyDisplay: "code", maximumFractionDigits: currency === "kwd" ? 3 : currency === "jpy" ? 0 : 2,
  }).format(major));
});

test("legacy price mode, interval, amount and mapping failures are explicit and never fabricated", async () => {
  for (const patch of [{ livemode: true }, { unit_amount: 999 }, { recurring: { interval: "month", interval_count: 2 } },
    { recurring: { interval: "year", interval_count: 1 } }]) {
    const f = contextFixture();
    f.sdk.state.priceOverrides = patch;
    const context = await f.load({ configuredPriceIds: ["price_legacy"] });
    expect(context.products).toEqual([]);
    expect(context.warnings).toContainEqual({ code: "product_mismatch", priceId: "price_legacy" });
  }
  const unknown = contextFixture();
  unknown.resolve.mockReturnValue(null);
  expect((await unknown.load({ configuredPriceIds: ["price_unknown"] })).warnings).toContainEqual({ code: "product_unmapped", priceId: "price_unknown" });
  const forbidden = contextFixture();
  forbidden.sdk.state.failure = 403;
  const unavailable = await forbidden.load({ configuredPriceIds: ["price_forbidden"] });
  expect(unavailable.products).toEqual([]);
  expect(unavailable.warnings).toContainEqual({ code: "product_unavailable", priceId: "price_forbidden" });
});

test("product cap returns explicit incompleteness and performs at most 100 legacy reads", async () => {
  const f = contextFixture();
  const context = await f.load({ configuredPriceIds: Array.from({ length: 101 }, (_, index) => `price_${index}`) });
  expect(context.products).toHaveLength(100);
  expect(context.productsComplete).toBe(false);
  expect(context.warnings).toContainEqual({ code: "product_limit" });
  expect(f.sdk.requests.filter((request) => request.path.startsWith("/v1/prices/"))).toHaveLength(100);
});

test("Coupon amount labels use the currency's own precision and pagination is validated before reads", async () => {
  const f = contextFixture();
  const terms = f.coupon.specification.terms;
  if (terms.kind !== "coupon") {
    throw new Error("coupon_fixture_expected");
  }
  f.coupon.specification.terms = { ...terms, discount: { kind: "amount", currency: "jpy", amountMinor: 1200 } };
  const context = await f.load();
  expect(context.coupons.items[0].label).toMatch(/JPY.*1,200/);
  const invalid = contextFixture();
  await expect(invalid.load({ couponLimit: 101 })).rejects.toThrow("discount_resources_context_invalid_page");
  expect(invalid.list).not.toHaveBeenCalled();
});

function sdkFixture() {
  const requests: { path: string; method: string; query: URLSearchParams; parameters: URLSearchParams; idempotencyKey: string | null }[] = [];
  const state = { hasMore: false, liveObject: false, extraCurrency: false, failure: 0, priceOverrides: {} as Record<string, unknown>,
    couponProducts: ["prod_allowed"], couponReadFailure: false, couponExists: true,
    couponMaxRedemptions: null as number | null, couponRedeemBy: null as number | null, couponTimesRedeemed: 0,
    codeMaxRedemptions: null as number | null, codeExpiresAt: null as number | null, codeTimesRedeemed: 0 };
  const stripe = new Stripe("sk_test_fake_resource_transport", {
    apiVersion: "2026-08-26.dahlia", maxNetworkRetries: 0,
    httpClient: Stripe.createFetchHttpClient(async (input, init) => {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      const parameters = new URLSearchParams(typeof init?.body === "string" ? init.body : "");
      requests.push({ path: url.pathname, method: init?.method ?? "GET", query: url.searchParams, parameters, idempotencyKey: new Headers(init?.headers).get("Idempotency-Key") });
      let object: object;
      let status = 200;
      if (url.pathname === "/v1/account") {
        object = { id: "acct_adapter", object: "account" };
      } else if (url.pathname === "/v1/balance") {
        object = { object: "balance", livemode: false, available: [], pending: [] };
      } else if (state.failure) {
        status = state.failure;
        object = { error: { type: "invalid_request_error", code: status === 404 ? "resource_missing" : "permission_denied", message: "fake provider refusal" } };
      } else if (url.pathname.startsWith("/v1/prices/")) {
        object = { id: url.pathname.split("/").at(-1), object: "price", active: true, livemode: false, product: "prod_legacy",
          unit_amount: 1200, currency: "usd", recurring: { interval: "month", interval_count: 1 }, billing_scheme: "per_unit", transform_quantity: null, ...state.priceOverrides };
      } else if (url.pathname.startsWith("/v1/coupons")) {
        const expanded = [url.searchParams.get("expand[0]"), url.searchParams.get("expand[1]")];
        object = { id: parameters.get("id") ?? url.pathname.split("/").at(-1), object: "coupon", amount_off: null, currency: null,
          percent_off: 12.5, duration: "once", duration_in_months: null,
          ...(expanded.includes("applies_to") ? { applies_to: { products: state.couponProducts } } : {}),
          ...(expanded.includes("currency_options") ? { currency_options: state.extraCurrency ? { eur: { amount_off: 1000 } } : {} } : {}), max_redemptions: state.couponMaxRedemptions,
          redeem_by: state.couponRedeemBy, livemode: state.liveObject, valid: true, times_redeemed: state.couponTimesRedeemed,
          metadata: { promotion_operation_id: "operation", promotion_revision_id: "campaign:1:discount" } };
        if (init?.method === "POST") {
          state.couponExists = true;
        } else if (!state.couponExists) {
          status = 404;
          object = { error: { type: "invalid_request_error", code: "resource_missing", message: "fake coupon not created" } };
        } else if (state.couponReadFailure) {
          status = 503;
          object = { error: { type: "api_error", message: "fake verification read unavailable" } };
        }
      } else {
        const code = { id: "promo_object", object: "promotion_code", active: !state.hasMore, code: "WELCOME", customer: "cus_allowed", customer_account: null,
          expires_at: state.codeExpiresAt, max_redemptions: state.codeMaxRedemptions, livemode: state.liveObject, times_redeemed: state.codeTimesRedeemed, promotion: { type: "coupon", coupon: "coupon_parent" },
          restrictions: { first_time_transaction: true, minimum_amount: 1200, minimum_amount_currency: "usd",
            ...(state.extraCurrency ? { currency_options: { eur: { minimum_amount: 1000 } } } : {}) },
          metadata: { promotion_operation_id: "operation", promotion_revision_id: "campaign:1:discount" } };
        object = init?.method === "GET" && url.pathname === "/v1/promotion_codes"
          ? { object: "list", url: url.pathname, data: [code], has_more: state.hasMore } : code;
      }
      return new Response(JSON.stringify(object), { status, headers: { "content-type": "application/json", "request-id": "req_fake" } });
    }),
  });
  return { stripe, requests, state };
}

function contextFixture() {
  const sdk = sdkFixture();
  const scope = { provider: "stripe", accountId: "acct_adapter", mode: "test" } as const;
  const product = { id: "context-product", revision: 1, name: "Context product", kind: "subscription" as const,
    price: { amountMinor: 1200, currency: "usd", interval: "month" as const }, packages: [{ id: "context-package", revision: 1 }], meters: [], maximumQuantity: 1 };
  const registry = createCatalogRegistry({ schemaVersion: 1, products: [product],
    entitlements: [{ id: "context-feature", revision: 1, name: "Context feature", kind: "feature", scope: { kind: "workspace" }, combination: "union" }],
    packages: [{ id: "context-package", revision: 1, name: "Context package", kind: "package", effects: [
      { id: "context-access", kind: "feature", entitlement: { id: "context-feature", revision: 1 }, validity: "subscription_access" },
    ] }], wallets: [], meters: [], sales: [] });
  const coupon: DiscountResource = { ...couponResource(), status: "ready", desiredState: "enabled", providerObjectId: "coupon_ready" };
  const list = vi.fn<DiscountResourcesRepo["list"]>(async () => ({ items: [coupon], nextCursor: "more-coupons" }));
  const resolve = vi.fn<(input: { priceId: string; interval: "month" | "year" }) => typeof product | null>(() => product);
  async function load(input: { bindings?: readonly PaymentBinding[]; configuredPriceIds?: string[]; couponLimit?: number; couponCursor?: string } = {}) {
    const provider = await createStripeDiscountResourcesProvider({ stripe: sdk.stripe });
    return loadDiscountResourcesContext({ scope: provider.scope, repo: { list }, bindings: input.bindings ?? [], registry,
      configuredPriceIds: input.configuredPriceIds ?? [], readPrice: (priceId) => sdk.stripe.prices.retrieve(priceId), resolveLegacyProduct: resolve,
      couponLimit: input.couponLimit, couponCursor: input.couponCursor });
  }
  return { sdk, scope, product, coupon, list, resolve, load };
}

function codeResource(): DiscountResource {
  return { operationId: "operation", accountId: "acct_adapter", mode: "test", requestKey: "request", revisionId: "campaign:1:discount", kind: "promotion_code",
    couponResourceId: "local-coupon", specification: { source: "create", importObjectId: null, couponId: "coupon_parent", terms: {
      kind: "promotion_code", couponResourceId: "local-coupon", code: "WELCOME", customerId: "cus_allowed", expiresAt: null, maxRedemptions: null,
      firstTimeTransaction: true, minimumAmountMinor: 1200, minimumAmountCurrency: "usd" } },
    providerIdempotencyKey: "stable-create-key", providerObjectId: null, desiredState: "enabled", status: "writing", providerSnapshot: null,
    lastError: null, leaseToken: "lease", leaseUntil: 1_800_000_120_000, createdAt: 1_800_000_000_000, updatedAt: 1_800_000_000_000,
    verifiedAt: null, firstAttemptAt: 1_800_000_000_000, version: 1 };
}

function couponResource(): DiscountResource {
  const resource = codeResource();
  return { ...resource, kind: "coupon", couponResourceId: null, specification: { source: "create", importObjectId: null, couponId: null,
    terms: { kind: "coupon", discount: { kind: "percent", basisPoints: 1250 }, duration: { kind: "once" }, productIds: ["prod_allowed"], redeemBy: null, maxRedemptions: null } } };
}
