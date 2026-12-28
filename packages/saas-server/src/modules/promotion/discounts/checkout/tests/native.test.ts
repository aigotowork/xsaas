import { beforeEach, expect, test, vi } from "vitest";
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import type { PurchaseSnapshot } from "@xsaas/saas-server/modules/billing/model/index.ts";
import type { CheckoutDiscountService } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";
import { checkoutContext, NOW } from "./test-fixtures";

const mocks = vi.hoisted(() => ({ getAdmission: vi.fn(), enabled: false, requested: true, provider: vi.fn(), availability: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/modules/billing/subscriptions/service.ts", () => ({ ensureStripeCustomer: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/analytics/producers/commerce/producer.ts", () => ({ bindCommerceContext: vi.fn(), recordCommerceCheckout: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/orders/runtime.ts", () => ({ readPurchaseOrderFacts: vi.fn() }));

import { getReadiness, startCheckout } from "@xsaas/saas-server/modules/billing/commerce/index.ts";

beforeEach(() => {
  mocks.enabled = false;
  mocks.requested = true;
  vi.clearAllMocks();
  mocks.getAdmission.mockResolvedValue(null);
  mocks.availability.mockImplementation(async () => ({ enabled: mocks.enabled, requested: mocks.requested }));
});

test("copying and reinjecting Billing capabilities leaves an unused admission store unopened", () => {
  const runtime = createTestBillingRuntime({ now: NOW });
  const checkout = { ...runtime.checkout, discounts: { ...runtime.checkout.discounts } };
  const copied = createTestBillingRuntime({ ...runtime, checkout });
  expect(copied.checkout.discounts.getAdmission).toBe(runtime.checkout.discounts.getAdmission);
  expect(copied.checkout.createProvider).toBe(runtime.checkout.createProvider);
});

test("readiness refuses unconfigured collection even when checkout was requested and a binding exists", async () => {
  const f = fixture();
  expect(await getReadiness({ productRef: f.input.productRef, runtime: f.runtime })).toEqual({ status: "blocked", code: "product_not_for_sale" });
  mocks.enabled = true;
  expect(await getReadiness({ productRef: f.input.productRef, runtime: f.runtime })).toMatchObject({ status: "ready" });
  expect(mocks.provider).not.toHaveBeenCalled();
});

test("a fresh actual checkout refuses unconfigured collection before provider creation", async () => {
  const f = fixture();
  await expect(startCheckout({ ...f.input, runtime: f.runtime })).rejects.toMatchObject({ code: "billing_product_not_for_sale" });
  expect(mocks.provider).not.toHaveBeenCalled();
});

test("saved native purchase replays before feature, current catalog and provider reads", async () => {
  const f = fixture();
  f.row.value = { target: f.input.target, id: "purchase", productRef: f.input.productRef,
    binding: f.binding, providerScope: f.binding, reason: "native_checkout", updatedAt: NOW, quantity: f.input.quantity, actorId: f.input.actorId, requestKey: f.input.requestKey,
    requestPayload: canonical(f.input), status: "pending", createdAt: NOW, checkoutSessionId: "cs_original", checkoutUrl: "https://checkout.example/original",
    customerId: null, subscriptionId: null, subscriptionItemId: null, cancelAt: null, discountSnapshot: null };
  f.registry.getProduct.mockImplementation(() => { throw new Error("old product no longer on sale"); });
  expect(await startCheckout({ ...f.input, runtime: f.runtime })).toMatchObject({ url: "https://checkout.example/original", purchase: { id: "purchase" } });
  expect(mocks.provider).not.toHaveBeenCalled();
  expect(mocks.getAdmission).toHaveBeenCalledExactlyOnceWith({ target: f.input.target,
    requestKey: `native:${f.input.requestKey}`, requestPayload: canonical(f.input) });
  expect(f.registry.getProduct).not.toHaveBeenCalled();
  expect(mocks.availability).not.toHaveBeenCalled();
});

function fixture() {
  const context = checkoutContext();
  const binding = { ...context.scope, productRef: context.productRef, productId: context.productId, priceId: context.priceId, verifiedPrice: context.price };
  const row: { value: PurchaseSnapshot | null } = { value: null };
  const entitlementRef = { id: "native-checkout-access", revision: 1 };
  const packageRef = { id: "native-checkout-package", revision: 1 };
  const catalog = createCatalogRegistry({
    schemaVersion: 1,
    entitlements: [{ ...entitlementRef, name: "Native checkout access", kind: "feature", scope: { kind: "workspace" }, combination: "union" }],
    wallets: [],
    packages: [{ ...packageRef, name: "Native checkout package", kind: "package",
      effects: [{ id: "access", kind: "feature", entitlement: entitlementRef, validity: "subscription_access" }] }],
    products: [{ ...context.productRef, name: "Native checkout", kind: "subscription",
      price: context.price, maximumQuantity: 10, packages: [packageRef], meters: [] }],
    meters: [],
    sales: [{ id: context.productRef.id, product: context.productRef }],
  });
  const registry = { ...catalog, getProduct: vi.fn(catalog.getProduct) };
  const discounts: CheckoutDiscountService = {
    getAdmission: mocks.getAdmission,
    preview: vi.fn<CheckoutDiscountService["preview"]>().mockRejectedValue(new Error("unexpected_discount_preview")),
    admit: vi.fn<CheckoutDiscountService["admit"]>().mockRejectedValue(new Error("unexpected_discount_admission")),
    linkProvider: vi.fn<CheckoutDiscountService["linkProvider"]>().mockRejectedValue(new Error("unexpected_discount_link")),
  };
  const runtime = createTestBillingRuntime({ now: NOW, bindings: [binding], registry, checkout: {
    discounts, availability: mocks.availability,
    configuredScope: { ...context.scope, scopeValid: true }, createProvider: mocks.provider, injectedProvider: false,
    ensureCustomer: vi.fn().mockRejectedValue(new Error("unexpected_customer_creation")),
    resolveActor: vi.fn().mockRejectedValue(new Error("unexpected_actor_read")),
    bindAnalytics: vi.fn().mockRejectedValue(new Error("unexpected_analytics_bind")),
    recordAnalytics: vi.fn().mockRejectedValue(new Error("unexpected_analytics_record")),
  } });
  runtime.repo = { ...runtime.repo, checkout: { ...runtime.repo.checkout, readByRequest: async () => row.value } };
  return { binding, row, runtime, registry, input: { target: context.target, productRef: context.productRef, quantity: context.quantity,
    actorId: context.actorId, requestKey: "checkout-request", returnUrl: "https://shop.example/return" } };
}
