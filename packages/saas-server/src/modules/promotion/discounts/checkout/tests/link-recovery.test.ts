/** @aiPurpose Fault and replay the real native Checkout service/store SQL; SQLite is not Cloudflare D1 acceptance. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { eq } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { billingPurchaseTable as purchases, billingCommerceRequestTable as requests } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { promotionCheckoutAdmissionTable as admissions } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { canonical, targetFields } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { startCheckout } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { createSqliteD1 } from "@xsaas/app/tests/fixtures/sqlite-d1.ts";
import { createCheckoutLinkFixture, saveCheckoutLinkPurchase } from "@xsaas/app/tests/fixtures/checkout-link-recovery.ts";

const ports = vi.hoisted(() => ({ providerFactory: vi.fn(), features: vi.fn(), bind: vi.fn(), record: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/config/features/runtime.ts", () => ({ getRuntimeFeatures: ports.features }));
vi.mock("@xsaas/app/config/server.ts", () => ({ getServerConfig: () => ({ billing: { accountId: "acct_checkout", mode: "test", scopeValid: true }, switches: { promotionAdmissions: false } }) }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/stripe.ts", () => ({ createStripeCheckoutProvider: ports.providerFactory }));
vi.mock("@xsaas/saas-server/modules/billing/subscriptions/service.ts", () => ({ ensureStripeCustomer: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/analytics/producers/commerce/producer.ts", () => ({ bindCommerceContext: ports.bind, recordCommerceCheckout: ports.record }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/orders/runtime.ts", () => ({ readPurchaseOrderFacts: vi.fn() }));

const adapters: ReturnType<typeof createSqliteD1>[] = [];

beforeEach(() => {
  vi.resetAllMocks();
  ports.features.mockResolvedValue({ billingCheckout: { enabled: false, requested: false } });
  ports.providerFactory.mockRejectedValue(new Error("provider_must_not_be_created_for_replay"));
  ports.bind.mockResolvedValue(undefined);
  ports.record.mockResolvedValue(undefined);
});

afterEach(() => {
  for (const adapter of adapters.splice(0)) {
    adapter.sqlite.close();
  }
});

test.each([true, false])("fresh link failure rolls both associations back and original retry converges (discount=%s)", async (discounted) => {
  const f = await fixture(discounted);
  f.sqlite.exec("CREATE TRIGGER fail_admission_link BEFORE UPDATE OF providerObjectId ON promotion_checkout_admission BEGIN SELECT RAISE(ABORT, 'synthetic_admission_link_failure'); END");
  await expect(startCheckout({ ...f.input, analyticsContextId: "context_original", runtime: f.runtime }))
    .rejects.toThrow("synthetic_admission_link_failure");
  const [saved] = await f.db.select().from(purchases);
  expect(saved).toMatchObject({ checkoutSessionId: null, discountSnapshot: f.admission.snapshot, requestPayload: canonical(f.input) });
  expect(await f.db.select().from(admissions)).toEqual([f.admission]);
  expect(f.calls).toHaveLength(1);
  expect(ports.record).not.toHaveBeenCalled();
  f.sqlite.exec("DROP TRIGGER fail_admission_link");
  const runtime = { ...f.replayRuntime, checkout: { ...f.replayRuntime.checkout, createProvider: async () => f.provider } };
  const replay = await startCheckout({ ...f.input, analyticsContextId: "context_retry", runtime });
  expect(replay).toMatchObject({ url: f.checkout.url, purchase: { id: saved.id, checkoutSessionId: f.checkout.sessionId,
    target: f.input.target, productRef: f.input.productRef, binding: f.binding, discountSnapshot: f.admission.snapshot } });
  expect(await f.db.select().from(admissions)).toEqual([{ ...f.admission, providerObjectId: f.checkout.sessionId }]);
  expect(await startCheckout({ ...f.input, runtime })).toEqual(replay);
  expect(f.calls).toHaveLength(2);
  expect(f.calls.every((call) => call.idempotencyKey === `billing-purchase:${saved.id}` && call.returnUrl === f.input.returnUrl)).toBe(true);
  expect(ports.providerFactory).not.toHaveBeenCalled();
  expect(ports.features).not.toHaveBeenCalled();
  expect(ports.bind).toHaveBeenCalledExactlyOnceWith({ purchaseId: saved.id, contextId: "context_original" });
  expect(ports.record).toHaveBeenCalledOnce();
});

test("replay refuses an admission already linked to another Session", async () => {
  const f = await fixture();
  const saved = await saveCheckoutLinkPurchase({ fixture: f });
  await f.db.update(admissions).set({ providerObjectId: "cs_different" }).where(eq(admissions.admissionId, f.admission.admissionId));
  await expect(startCheckout({ ...f.input, runtime: f.replayRuntime })).rejects.toThrow("discount_provider_link_conflict");
  expect(await f.db.select().from(purchases)).toEqual([saved]);
  expect(await f.db.select().from(admissions)).toEqual([{ ...f.admission, providerObjectId: "cs_different" }]);
  expect(f.calls).toEqual([]);
  expect(ports.providerFactory).not.toHaveBeenCalled();
});

test.each(["purchase", "admission"])("changed %s parameters refuse before repairing the link", async (subject) => {
  const f = await fixture();
  const saved = await saveCheckoutLinkPurchase({ fixture: f });
  const changed = { ...f.input, quantity: f.input.quantity + 1 };
  if (subject === "admission") {
    await f.db.update(admissions).set({ requestPayload: canonical(changed) }).where(eq(admissions.admissionId, f.admission.admissionId));
  }
  await expect(startCheckout({ ...(subject === "purchase" ? changed : f.input), runtime: f.replayRuntime }))
    .rejects.toThrow(subject === "purchase" ? "request_conflict" : "discount_admission_conflict");
  expect(await f.db.select().from(purchases)).toEqual([saved]);
  expect((await f.db.select().from(admissions))[0].providerObjectId).toBeNull();
  expect(f.calls).toEqual([]);
  expect(ports.providerFactory).not.toHaveBeenCalled();
});

test("historical purchase without an admission replays without provider or current sales", async () => {
  const f = await fixture();
  await f.db.delete(admissions).where(eq(admissions.admissionId, f.admission.admissionId));
  const saved = await saveCheckoutLinkPurchase({ fixture: f });
  expect(await startCheckout({ ...f.input, runtime: f.replayRuntime })).toMatchObject({ purchase: { id: saved.id }, url: f.checkout.url });
  expect(await f.db.select().from(admissions)).toEqual([]);
  expect(f.calls).toEqual([]);
  expect(ports.providerFactory).not.toHaveBeenCalled();
});

test("same request in another resource scope cannot receive the original Session", async () => {
  const f = await fixture();
  await saveCheckoutLinkPurchase({ fixture: f });
  const target = { ...f.input.target, resource: { kind: "project", id: "other-resource" } };
  const [other] = await f.db.insert(admissions).values({ scopeKey: targetFields(target).scopeKey, requestKey: f.admission.requestKey,
    requestPayload: canonical({ ...f.input, target }), checkoutContext: { ...f.context, target },
    snapshot: f.admission.snapshot, createdAt: f.admission.createdAt, providerObjectId: "cs_other_scope" }).returning();
  await startCheckout({ ...f.input, runtime: f.replayRuntime });
  expect(await f.db.select().from(admissions).where(eq(admissions.admissionId, other.admissionId))).toEqual([other]);
  expect(await f.db.select().from(admissions).where(eq(admissions.admissionId, f.admission.admissionId)))
    .toEqual([{ ...f.admission, providerObjectId: f.checkout.sessionId }]);
  expect(f.calls).toEqual([]);
});

test("repairs the Session saved by a competitor during preparation without another create", async () => {
  const f = await fixture();
  const saved = await saveCheckoutLinkPurchase({ fixture: f, linked: false });
  ports.providerFactory.mockImplementation(async () => {
    await f.db.update(purchases).set({ checkoutSessionId: f.checkout.sessionId, checkoutUrl: f.checkout.url }).where(eq(purchases.id, saved.id));
    return f.provider;
  });
  expect(await startCheckout({ ...f.input, runtime: f.replayRuntime })).toMatchObject({ purchase: { id: saved.id, checkoutSessionId: f.checkout.sessionId } });
  expect(await f.db.select().from(admissions)).toEqual([{ ...f.admission, providerObjectId: f.checkout.sessionId }]);
  expect(f.calls).toEqual([]);
  expect(ports.providerFactory).toHaveBeenCalledOnce();
  expect(ports.bind).not.toHaveBeenCalled();
  expect(ports.record).not.toHaveBeenCalled();
});

test("fresh success retains GA binding and projection while replays do not duplicate them", async () => {
  const f = await fixture();
  const result = await startCheckout({ ...f.input, analyticsContextId: "original_context", runtime: f.runtime });
  expect(ports.bind).toHaveBeenCalledExactlyOnceWith({ purchaseId: result.purchase.id, contextId: "original_context" });
  expect(ports.record).toHaveBeenCalledExactlyOnceWith({ purchase: result.purchase, occurredAt: expect.any(Number) });
  expect(await f.db.select().from(admissions)).toEqual([{ ...f.admission, providerObjectId: f.checkout.sessionId }]);
  expect(await startCheckout({ ...f.input, analyticsContextId: "another_context", runtime: f.replayRuntime })).toEqual(result);
  expect(ports.bind).toHaveBeenCalledOnce();
  expect(ports.record).toHaveBeenCalledOnce();
  expect(f.calls).toHaveLength(1);
});

async function fixture(discounted = true) {
  const adapter = createSqliteD1({ tables: [admissions, requests] });
  adapters.push(adapter);
  const config = getTableConfig(purchases);
  adapter.sqlite.exec(`CREATE TABLE "${config.name}" (${config.columns.map((column) => `"${column.name}" ${column.getSQLType()}${column.primary ? " PRIMARY KEY" : ""}${column.notNull ? " NOT NULL" : ""}`).join(",")})`);
  // Purchase JSON lookup indexes are unrelated to this replay; all native unique identity indexes remain enabled.
  for (const index of config.indexes) {
    if (index.config.columns.every((column) => "name" in column)) {
      adapter.sqlite.exec(`CREATE ${index.config.unique ? "UNIQUE" : ""} INDEX "${index.config.name}" ON "${config.name}" (${index.config.columns.map((column) => `"${"name" in column ? column.name : ""}"`).join(",")})`);
    }
  }
  const result = await createCheckoutLinkFixture({ database: adapter.database, discounted });
  result.runtime.checkout = { ...result.runtime.checkout, availability: ports.features,
    bindAnalytics: ports.bind, recordAnalytics: ports.record };
  result.replayRuntime.checkout = { ...result.replayRuntime.checkout, createProvider: ports.providerFactory,
    availability: ports.features, bindAnalytics: ports.bind, recordAnalytics: ports.record };
  return { ...result, sqlite: adapter.sqlite };
}
