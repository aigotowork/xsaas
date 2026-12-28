import { createTestBillingContext, createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Verify commerce query isolation, identity, pagination and actual D1 index access. */
import { env } from "cloudflare:workers";
import { and, eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { billingFulfillmentTable, billingPaymentFactTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/registry.ts";
import type { CatalogDocument } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { CheckoutProvider, PaymentBinding, PaymentFact } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import { startCheckout, listPurchases } from "@xsaas/saas-server/modules/billing/commerce/service.ts";
import { processPaymentFact } from "@xsaas/saas-server/modules/billing/commerce/payments.ts";
import { retryFulfillment } from "@xsaas/saas-server/modules/billing/fulfillment/service.ts";
import { listAdminPurchases, getAdminPurchase, listAdminPaymentFacts } from "@xsaas/saas-server/modules/billing/queries/commerce.ts";
import { listAdminFulfillments, listAdminFulfillmentAttempts } from "@xsaas/saas-server/modules/billing/queries/fulfillments.ts";
import { listAdminSubscriptions } from "@xsaas/saas-server/modules/billing/queries/subscriptions.ts";
import { lookupBillingObject } from "@xsaas/saas-server/modules/billing/queries/lookup.ts";
import type { BillingQueryScope } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";

const NOW = Date.UTC(2026, 9, 1);
const END = Date.UTC(2027, 9, 1);
const PRODUCT = { id: "console-product", revision: 1 };
const PACKAGE = { id: "console-package", revision: 1 };
const WALLET = { id: "console-credit", revision: 1 };

describe("staff billing commerce queries on real D1", () => {
  test("root pagination covers selected scopes and binds all filters across equal timestamps", async () => {
    const f = await fixture();
    await checkout({ fixture: f, requestKey: "second" });
    await checkout({ fixture: f, requestKey: "resource", resource: { kind: "project", id: "same-project" } });
    const query = { scope: { kind: "workspace", workspaceId: f.target.workspaceId, includeResources: true } as const, page: { limit: 1 } };
    const first = await listAdminPurchases({ input: query, runtime: createTestBillingRuntime(f.runtime) });
    expect(first.items).toHaveLength(1);
    expect(first.nextCursor).not.toBeNull();
    const second = await listAdminPurchases({ input: { ...query, page: { limit: 1, cursor: first.nextCursor! } }, runtime: createTestBillingRuntime({ ...f.runtime, now: NOW + 1000 }) });
    expect(second.items[0].purchase.id).not.toBe(first.items[0].purchase.id);
    await expect(listAdminPurchases({ input: { ...query, status: "paid", page: { cursor: first.nextCursor! } }, runtime: createTestBillingRuntime(f.runtime) })).rejects.toThrow("invalid_billing_cursor");
    const base = await listAdminPurchases({ input: { scope: { ...query.scope, includeResources: false } }, runtime: createTestBillingRuntime(f.runtime) });
    expect(base.items).toHaveLength(2);
    const exact = await listAdminPurchases({ input: { scope: { kind: "target", target: { ...f.target, resource: { kind: "project", id: "same-project" } } } }, runtime: createTestBillingRuntime(f.runtime) });
    expect(exact.items).toHaveLength(1);
    await expect(listAdminFulfillments({ input: { scope: query.scope, page: { cursor: first.nextCursor! } }, runtime: createTestBillingRuntime(f.runtime) })).rejects.toThrow("invalid_billing_cursor");
    await expect(listAdminPurchases({ input: { scope: query.scope, time: { from: NOW - 100 * 86_400_000, until: NOW } }, runtime: createTestBillingRuntime(f.runtime) })).rejects.toThrow();
    expect(await getAdminPurchase({ input: { purchaseId: f.purchaseId, scope: { kind: "workspace", workspaceId: "other", includeResources: true } }, runtime: createTestBillingRuntime(f.runtime) })).toBeNull();
    const localLookup = { selector: { kind: "purchase", id: f.purchaseId } as const, scope: { kind: "target", target: f.target } as const };
    expect((await lookupBillingObject({ input: localLookup, runtime: createTestBillingRuntime(f.runtime) })).items).toEqual([
      { kind: "purchase", id: f.purchaseId, purchaseId: f.purchaseId, target: f.target },
    ]);
    expect((await lookupBillingObject({ input: { ...localLookup, scope: { kind: "target", target: { workspaceId: "other" } } }, runtime: createTestBillingRuntime(f.runtime) })).items).toEqual([]);
    expect((await listAdminPurchases({ input: { scope: query.scope, actorEmail: f.email }, runtime: createTestBillingRuntime(f.runtime) })).items).toHaveLength(3);
    expect((await listAdminPurchases({ input: { scope: query.scope, memberEmail: f.email }, runtime: createTestBillingRuntime(f.runtime) })).items).toHaveLength(3);
    await createTestBillingContext(createTestBillingRuntime(f.runtime)).db.update(teamMembershipTable).set({ isActive: 0 }).where(eq(teamMembershipTable.teamId, f.target.workspaceId));
    expect((await listAdminPurchases({ input: { scope: query.scope, memberEmail: f.email }, runtime: createTestBillingRuntime(f.runtime) })).items).toHaveLength(0);
  });

  test("payment facts, twelve effects and multiple attempts keep independent identities and counts", async () => {
    const f = await fixture();
    const payment = await processPaymentFact({ fact: f.fact, runtime: createTestBillingRuntime(f.runtime) });
    await processPaymentFact({ fact: { ...f.fact, eventId: "duplicate-paid" }, runtime: createTestBillingRuntime(f.runtime) });
    const scope: BillingQueryScope = { kind: "target", target: f.target };
    const detail = await getAdminPurchase({ input: { purchaseId: f.purchaseId, scope }, runtime: createTestBillingRuntime(f.runtime) });
    expect(detail?.fulfillments.succeeded).toBe(1);
    expect(detail?.fulfillments.scheduled).toBe(11);
    expect((await listPurchases({ target: f.target, runtime: createTestBillingRuntime(f.runtime) })).items[0].fulfillmentStatus).toBe("pending");
    const facts = await listAdminPaymentFacts({ input: { purchaseId: f.purchaseId, scope, page: { limit: 1 } }, runtime: createTestBillingRuntime(f.runtime) });
    expect(facts.items).toHaveLength(1);
    expect(facts.nextCursor).not.toBeNull();
    const effects = await listAdminFulfillments({ input: { scope, paymentFactId: facts.items[0].id }, runtime: createTestBillingRuntime(f.runtime) });
    expect(effects.items).toHaveLength(12);
    expect(new Set(effects.items.map((item) => item.id)).size).toBe(12);
    expect(effects.items.reduce((sum, item) => sum + item.attemptCount, 0)).toBe(1);
    const delivered = payment.fulfillments.find((item) => item.status === "succeeded")!;
    const attempts = await listAdminFulfillmentAttempts({ input: { scope, fulfillmentId: delivered.id, page: { limit: 1 } }, runtime: createTestBillingRuntime(f.runtime) });
    expect(attempts.items[0]).toMatchObject({ outcome: "succeeded", code: null });
    const { db } = createTestBillingContext(createTestBillingRuntime(f.runtime));
    await db.update(billingFulfillmentTable).set({ status: "blocked", code: "rule_missing" }).where(eq(billingFulfillmentTable.id, delivered.id));
    const blocked = await listAdminFulfillments({ input: { scope, status: "blocked", code: "rule_missing" }, runtime: createTestBillingRuntime(f.runtime) });
    expect(blocked.items[0]).toMatchObject({ id: delivered.id, code: "rule_missing", attemptCount: 1 });
    expect((await getAdminPurchase({ input: { purchaseId: f.purchaseId, scope }, runtime: createTestBillingRuntime(f.runtime) }))?.fulfillments.blocked).toBe(1);
    const retried = await retryFulfillment({ workspaceId: f.target.workspaceId, fulfillmentId: delivered.id, actorId: f.actorId,
      reason: "rule_recovered", requestKey: "staff-retry", runtime: createTestBillingRuntime({ ...f.runtime, now: NOW + 1000 }) });
    expect(retried.id).toBe(delivered.id);
    const attemptPage = await listAdminFulfillmentAttempts({ input: { scope, fulfillmentId: delivered.id, page: { limit: 1 } }, runtime: createTestBillingRuntime(f.runtime) });
    expect(attemptPage.nextCursor).not.toBeNull();
    expect(attemptPage.items[0].reason).toBe("rule_recovered");
    const attemptNext = await listAdminFulfillmentAttempts({ input: { scope, fulfillmentId: delivered.id, page: { limit: 1, cursor: attemptPage.nextCursor! } }, runtime: createTestBillingRuntime(f.runtime) });
    expect(attemptNext.items[0].id).not.toBe(attemptPage.items[0].id);
  });

  test("scoped Stripe JSON field lookups cover retained facts with indexed plans", async () => {
    const f = await fixture();
    await processPaymentFact({ fact: f.fact, runtime: createTestBillingRuntime(f.runtime) });
    const input = { scope: { kind: "platform" } as const, selector: { kind: "provider" as const, object: { ...f.provider.scope, kind: "invoice" as const, id: f.fact.invoiceId! } } };
    const found = await lookupBillingObject({ input, runtime: createTestBillingRuntime({ ...f.runtime, now: END }) });
    expect(found.items.map((item) => item.id)).toEqual([f.purchaseId]);
    expect(found.coverage.limitations).toContain("only_persisted_provider_links");
    expect((await lookupBillingObject({ input: { ...input, selector: { ...input.selector, object: { ...input.selector.object, accountId: "other" } } }, runtime: createTestBillingRuntime(f.runtime) })).items).toEqual([]);
    const unknown = await listAdminPurchases({ input: { scope: input.scope, provider: { ...input.selector.object, kind: "charge", id: "ch_not_persisted" } }, runtime: createTestBillingRuntime(f.runtime) });
    expect(unknown.items).toEqual([]);
    expect(unknown.coverage).toMatchObject({ complete: false, limitations: ["only_persisted_provider_links", "legacy_provider_scope_unverified"] });
    const plan = await env.D1_DB.prepare("EXPLAIN QUERY PLAN SELECT purchaseId FROM billing_payment_fact WHERE provider=? AND accountId=? AND providerMode=? AND json_extract(fact, '$.invoiceId')=?")
      .bind(f.provider.scope.provider, f.provider.scope.accountId, f.provider.scope.mode, f.fact.invoiceId!).all<{ detail: string }>();
    expect(plan.results.some((row) => row.detail.includes("SEARCH") && row.detail.includes("billing_payment_provider_invoice"))).toBe(true);
    const pricePlan = await env.D1_DB.prepare("EXPLAIN QUERY PLAN SELECT id FROM billing_purchase WHERE provider=? AND accountId=? AND providerMode=? AND json_extract(bindingSnapshot, '$.priceId')=?")
      .bind(f.provider.scope.provider, f.provider.scope.accountId, f.provider.scope.mode, f.binding.priceId).all<{ detail: string }>();
    expect(pricePlan.results.some((row) => row.detail.includes("SEARCH") && row.detail.includes("billing_purchase_provider_price"))).toBe(true);
  });

  test("legacy-only subscriptions remain visible without fabricated product revisions or provider scope", async () => {
    const f = await fixture();
    const { db } = createTestBillingContext(createTestBillingRuntime(f.runtime));
    await db.update(teamTable).set({ stripeSubscriptionId: "sub_legacy", subscriptionStatus: "active" }).where(eq(teamTable.id, f.target.workspaceId));
    const input = { scope: { kind: "workspace", workspaceId: f.target.workspaceId, includeResources: true } as const, page: { limit: 1 } };
    const page = await listAdminSubscriptions({ input, runtime: createTestBillingRuntime(f.runtime) });
    expect(page.nextCursor).not.toBeNull();
    const second = await listAdminSubscriptions({ input: { ...input, page: { limit: 1, cursor: page.nextCursor! } }, runtime: createTestBillingRuntime(f.runtime) });
    const all = [...page.items, ...second.items];
    expect(all.map((item) => item.source).sort()).toEqual(["legacy_team_subscription", "native_purchase"]);
    expect(all.find((item) => item.source === "legacy_team_subscription")).toMatchObject({ productRef: null, providerScope: null, purchaseId: null, status: "active" });
    expect(page.coverage.complete).toBe(false);
  });

  test("queries observe stored state without executing pending fulfillment or payment recovery", async () => {
    const f = await fixture();
    await processPaymentFact({ fact: f.fact, runtime: createTestBillingRuntime(f.runtime) });
    const context = createTestBillingContext(createTestBillingRuntime(f.runtime));
    await context.db.update(billingPaymentFactTable).set({ processedAt: null }).where(eq(billingPaymentFactTable.purchaseId, f.purchaseId));
    const before = await context.db.select().from(billingFulfillmentTable).where(eq(billingFulfillmentTable.sourceId, f.purchaseId));
    await listAdminPurchases({ input: { scope: { kind: "target", target: f.target } }, runtime: createTestBillingRuntime({ ...f.runtime, now: NOW + 60 * 86_400_000 }) });
    await listAdminFulfillments({ input: { scope: { kind: "target", target: f.target }, sourceId: f.purchaseId }, runtime: createTestBillingRuntime({ ...f.runtime, now: NOW + 60 * 86_400_000 }) });
    expect(await context.db.select().from(billingFulfillmentTable).where(eq(billingFulfillmentTable.sourceId, f.purchaseId))).toEqual(before);
    expect((await context.db.select().from(billingPaymentFactTable).where(and(eq(billingPaymentFactTable.purchaseId, f.purchaseId), eq(billingPaymentFactTable.status, "paid"))).get())?.processedAt).toBeNull();
  });

  test("chosen platform, contextual and exception paths use declared index groups", async () => {
    const paths = [
      { index: "billing_purchase_created", query: 'SELECT id FROM billing_purchase WHERE createdAt>=? AND createdAt<? ORDER BY createdAt DESC,id DESC LIMIT 26', params: [NOW, NOW + 1000] },
      { index: "billing_purchase_product_created", query: 'SELECT id FROM billing_purchase WHERE productId=? AND productRevision=? AND createdAt>=? AND createdAt<? ORDER BY createdAt DESC,id DESC LIMIT 26', params: [PRODUCT.id, PRODUCT.revision, NOW, NOW + 1000] },
      { index: "billing_fulfillment_source_created", query: 'SELECT id FROM billing_fulfillment WHERE sourceKind=? AND sourceId=? ORDER BY createdAt DESC,id DESC LIMIT 26', params: ["purchase", "purchase"] },
      { index: "billing_fulfillment_attempt_started", query: 'SELECT id FROM billing_fulfillment_attempt WHERE fulfillmentId=? ORDER BY startedAt DESC,id DESC LIMIT 26', params: ["fulfillment"] },
      { index: "billing_payment_status_created", query: 'SELECT id FROM billing_payment_fact WHERE status=? AND createdAt>=? AND createdAt<? ORDER BY createdAt DESC,id DESC LIMIT 26', params: ["paid", NOW, NOW + 1000] },
      { index: "billing_operation_state_updated", query: 'SELECT operationId FROM billing_operation WHERE state=? AND updatedAt<? ORDER BY updatedAt DESC,createdAt DESC,operationId DESC LIMIT 26', params: ["reconciliation_required", NOW] },
      { index: "billing_event_operation_sequence", query: 'SELECT eventId FROM billing_event WHERE operationId=? ORDER BY sequence DESC,eventId DESC LIMIT 26', params: ["operation"] },
      { index: "billing_review_subject_created", query: 'SELECT id FROM billing_review WHERE subjectKind=? AND subjectId=? ORDER BY createdAt DESC,id DESC LIMIT 26', params: ["payment", "fact"] },
    ];
    for (const path of paths) {
      const plan = await env.D1_DB.prepare(`EXPLAIN QUERY PLAN ${path.query}`).bind(...path.params).all<{ detail: string }>();
      expect(plan.results.filter((row) => row.detail.includes("SEARCH")).map((row) => row.detail)).toEqual(expect.arrayContaining([expect.stringContaining(path.index)]));
    }
  });
});

async function fixture() {
  const scope = { provider: "stripe", accountId: `acct_${crypto.randomUUID()}`, mode: "test" } as const;
  const document: CatalogDocument = { schemaVersion: 1, entitlements: [], meters: [],
    wallets: [{ ...WALLET, name: "Credits", kind: "credit_wallet", scope: { kind: "workspace" }, unit: { id: "credit", maximum: 1000000 }, consumption: "earliest_expiry_first" }],
    packages: [{ ...PACKAGE, name: "Allowance", kind: "package", effects: [{ id: "monthly", kind: "credit_grant", wallet: WALLET, amount: 10,
      schedule: { kind: "recurring", interval: "month", anchor: "subscription_start" }, eligibility: "paid_coverage", expiry: { kind: "grant_period_end" } }] }],
    products: [{ ...PRODUCT, name: "Annual", kind: "subscription", price: { amountMinor: 1200, currency: "usd", interval: "year" }, packages: [PACKAGE], meters: [], maximumQuantity: 1 }], sales: [{ id: "sale", product: PRODUCT }] };
  const registry = createCatalogRegistry(document);
  const binding: PaymentBinding = { ...scope, productRef: PRODUCT, productId: "prod_query", priceId: "price_query", verifiedPrice: document.products[0].price };
  const provider: CheckoutProvider = { scope, async createCheckout({ purchase }) {
    return { sessionId: `cs_${purchase.id}`, url: "https://checkout.invalid/test", customerId: `cus_${purchase.id}`, subscriptionId: `sub_${purchase.id}`, subscriptionItemId: `si_${purchase.id}` };
  } };
  const runtime: CommerceRuntime = createTestBillingRuntime({ database: env.D1_DB, registry, bindings: [binding], provider, now: NOW });
  const { db } = createTestBillingContext(createTestBillingRuntime(runtime));
  const email = `${crypto.randomUUID()}@example.com`;
  const [user] = await db.insert(userTable).values({ email }).returning();
  const [team] = await db.insert(teamTable).values({ name: "Query workspace", slug: crypto.randomUUID(), createdAt: new Date(NOW) }).returning();
  await db.insert(teamMembershipTable).values({ teamId: team.id, userId: user.id, roleId: "owner", isActive: 1 });
  const target = { workspaceId: team.id };
  const result = await startCheckout({ target, productRef: PRODUCT, quantity: 1, actorId: user.id, requestKey: "first", returnUrl: "https://app.invalid/billing", runtime: createTestBillingRuntime(runtime) });
  const p = result.purchase;
  const fact: PaymentFact = { ...scope, eventId: "paid", objectId: "line", checkoutSessionId: p.checkoutSessionId!, customerId: p.customerId!, subscriptionId: p.subscriptionId!, subscriptionItemId: p.subscriptionItemId!,
    invoiceId: `in_${p.id}`, productId: binding.productId, priceId: binding.priceId, coverageKey: `coverage_${p.id}`, quantity: 1, status: "paid", coverageStart: NOW, coverageEnd: END, anchor: NOW, occurredAt: NOW };
  return { target, runtime, fact, provider, binding, email, actorId: user.id, purchaseId: p.id };
}

async function checkout({ fixture: f, requestKey, resource }: { fixture: Awaited<ReturnType<typeof fixture>>; requestKey: string; resource?: { kind: string; id: string } }) {
  return startCheckout({ target: { ...f.target, resource }, productRef: PRODUCT, quantity: 1, actorId: f.actorId, requestKey, returnUrl: "https://app.invalid/billing", runtime: createTestBillingRuntime(f.runtime) });
}
