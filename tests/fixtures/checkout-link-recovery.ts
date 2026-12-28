import { createTestBillingContext, createTestBillingRuntime } from "./billing-runtime";
/** @aiPurpose Share original native Checkout receipts between SQLite unit and real-D1 source coverage. */
import { billingPurchaseTable as purchases } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { promotionCheckoutAdmissionTable as admissions } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/registry.ts";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import type { CheckoutProvider, StartCheckoutInput } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import { canonical, targetFields } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { selectCheckoutDiscount } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { checkoutContext, checkoutOffer, NOW } from "@xsaas/saas-server/modules/promotion/discounts/checkout/tests/test-fixtures.ts";

export async function createCheckoutLinkFixture({ database, discounted = true }: { database: D1Database; discounted?: boolean }) {
  const context = checkoutContext();
  context.target = { workspaceId: crypto.randomUUID(), resource: { kind: "project", id: crypto.randomUUID() } };
  context.actorId = crypto.randomUUID();
  context.actor = { userId: context.actorId, personalWorkspaceId: context.target.workspaceId, verified: true, suspended: false };
  const decision = selectCheckoutDiscount({ context, offers: discounted ? [checkoutOffer()] : [], now: NOW });
  if (!decision.ok) {
    throw new Error(`checkout_link_fixture_${decision.code}`);
  }
  const wallet = { id: "link-credit", revision: 1 };
  const allowance = { id: "link-allowance", revision: 1 };
  const registry = createCatalogRegistry({ schemaVersion: 1, entitlements: [], meters: [], sales: [],
    wallets: [{ ...wallet, name: "Link credit", kind: "credit_wallet", scope: { kind: "workspace" },
      unit: { id: "credit", maximum: 1000 }, consumption: "earliest_expiry_first" }],
    packages: [{ ...allowance, name: "Link allowance", kind: "package", effects: [{ id: "original", kind: "credit_grant",
      wallet, amount: 1, eligibility: "paid_coverage", schedule: { kind: "payment_once" }, expiry: { kind: "never" } }] }],
    products: [{ ...context.productRef, name: "Original subscription", kind: "subscription", price: context.price,
      packages: [allowance], meters: [], maximumQuantity: context.quantity }] });
  const binding = { ...context.scope, productRef: context.productRef, productId: context.productId,
    priceId: context.priceId, verifiedPrice: context.price };
  const input: StartCheckoutInput = { target: context.target, productRef: context.productRef, quantity: context.quantity,
    actorId: context.actorId, requestKey: "original-request", returnUrl: "https://app.invalid/original-return" };
  const calls: Parameters<CheckoutProvider["createCheckout"]>[0][] = [];
  const checkout = { sessionId: `cs_${crypto.randomUUID()}`, url: "https://checkout.invalid/original",
    customerId: context.customerId!, subscriptionId: "sub_original", subscriptionItemId: "si_original" };
  const provider: CheckoutProvider = { scope: context.scope, async createCheckout(request) {
    calls.push(request);
    return checkout;
  } };
  const runtime: CommerceRuntime = createTestBillingRuntime({ database, registry, bindings: [binding], provider, now: NOW });
  const { db } = createTestBillingContext(createTestBillingRuntime(runtime));
  // The original admission is already durable; these tests exercise linkage, not campaign admission acceptance.
  const [admission] = await db.insert(admissions).values({ scopeKey: targetFields(input.target).scopeKey,
    requestKey: `native:${input.requestKey}`, requestPayload: canonical(input), checkoutContext: context,
    snapshot: decision.snapshot, providerObjectId: null, createdAt: NOW }).returning();
  const replayRuntime: CommerceRuntime = createTestBillingRuntime({ ...runtime, provider: undefined, bindings: [], now: NOW + 86_400_000,
    registry: { ...registry, getProduct() { throw new Error("current_product_unavailable"); } } });
  return { input, context, binding, admission, runtime, replayRuntime, db, calls, provider, checkout };
}

export async function saveCheckoutLinkPurchase({ fixture: f, linked = true }: {
  fixture: Awaited<ReturnType<typeof createCheckoutLinkFixture>>; linked?: boolean;
}) {
  const [row] = await f.db.insert(purchases).values({ ...targetFields(f.input.target), actorId: f.input.actorId,
    reason: "checkout", requestKey: f.input.requestKey, requestPayload: canonical(f.input), productId: f.input.productRef.id,
    productRevision: f.input.productRef.revision, bindingSnapshot: f.binding, discountSnapshot: f.admission.snapshot,
    quantity: f.input.quantity, provider: f.provider.scope.provider, accountId: f.provider.scope.accountId,
    providerMode: f.provider.scope.mode, status: "pending", customerId: f.checkout.customerId,
    checkoutSessionId: linked ? f.checkout.sessionId : null, checkoutUrl: linked ? f.checkout.url : null,
    createdAt: NOW, updatedAt: NOW }).returning();
  return row;
}
