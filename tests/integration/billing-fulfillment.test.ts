import { createTestBillingLedger } from "@xsaas/app/tests/fixtures/billing-ledger.ts";
import { createTestBillingContext, createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
import { env } from "cloudflare:workers";
import { describe, expect, test } from "vitest";
import { and, eq } from "drizzle-orm";
import { billingFulfillmentTable, billingGrantTable, billingPaymentFactTable, billingSourceTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/registry.ts";
import type { CatalogDocument, GrantExpiry } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { CheckoutProvider, PaymentFact, PaymentBinding } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import { startCheckout } from "@xsaas/saas-server/modules/billing/commerce/service.ts";
import { processPaymentFact, recoverPaidPurchases } from "@xsaas/saas-server/modules/billing/commerce/payments.ts";
import { ensureDueGrants, getFulfillment, grantPackage, previewGrant, retryFulfillment } from "@xsaas/saas-server/modules/billing/fulfillment/service.ts";
import { targetKey } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import type { Fulfillment } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";

const START = Date.UTC(2026, 0, 31);
const END = Date.UTC(2027, 0, 31);
const NEXT_MONTH = Date.UTC(2026, 1, 28);
const SCOPE = { provider: "stripe", accountId: "acct_fixture", mode: "test" } as const;
const PACKAGE = { id: "monthly-package", revision: 1 };
const PRODUCT = { id: "annual-product", revision: 1 };
const WALLET = { id: "credits", revision: 1 };
const ONCE_EFFECT = "once-credit";
const ONCE_DAYS = 7;
const DAY_MS = 86_400_000;

describe("native commerce and fulfillment on real D1", () => {
  test("different provider events and invoice identities for the same logical period issue once", async () => {
    const fixture = await purchaseFixture();
    const first = await processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) });
    const second = await processPaymentFact({ fact: { ...fixture.fact, eventId: "second", coverageKey: "second-invoice-same-period" }, runtime: createTestBillingRuntime(fixture.runtime) });
    expect(first.status).toBe("fulfilled");
    expect(second.fulfillments.map((item) => item.id)).toEqual(first.fulfillments.map((item) => item.id));
    await processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) });
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toHaveLength(1);
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0].available).toBe(10);
  });

  test("async unpaid gate creates no entitlement before confirmed payment", async () => {
    const fixture = await purchaseFixture();
    expect((await processPaymentFact({ fact: { ...fixture.fact, status: "pending" }, runtime: createTestBillingRuntime(fixture.runtime) })).status).toBe("pending");
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toHaveLength(0);
    await processPaymentFact({ fact: { ...fixture.fact, eventId: "async-paid" }, runtime: createTestBillingRuntime(fixture.runtime) });
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toHaveLength(1);
    await processPaymentFact({ fact: { ...fixture.fact, eventId: "late-unpaid", status: "pending" }, runtime: createTestBillingRuntime(fixture.runtime) });
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toHaveLength(1);
  });

  test("yearly paid coverage grants monthly with original Jan31 anchors and expired catch-up", async () => {
    const fixture = await purchaseFixture();
    const result = await processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) });
    expect(result.fulfillments).toHaveLength(12);
    expect(result.fulfillments.filter((item) => item.status === "scheduled")).toHaveLength(11);
    fixture.runtime.now = Date.UTC(2026, 3, 30);
    await ensureDueGrants({ target: fixture.target, runtime: createTestBillingRuntime(fixture.runtime) });
    const grants = (await fixture.ledger.listGrants({ target: fixture.target })).items;
    expect(grants.map((grant) => grant.startsAt).sort()).toEqual([START, Date.UTC(2026, 1, 28), Date.UTC(2026, 2, 31), Date.UTC(2026, 3, 30)].sort());
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0].available).toBe(10);
    fixture.runtime.now = END + 1;
    await ensureDueGrants({ target: fixture.target, runtime: createTestBillingRuntime(fixture.runtime) });
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toHaveLength(12);
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0].available).toBe(0);
  });

  test("checkout request replay reuses purchase/provider key and conflicts on changed target parameters", async () => {
    const fixture = await purchaseFixture();
    const replay = await startCheckout({ ...fixture.checkoutInput, runtime: createTestBillingRuntime(fixture.runtime) });
    expect(replay.purchase.id).toBe(fixture.purchaseId);
    await expect(startCheckout({ ...fixture.checkoutInput, quantity: 2, runtime: createTestBillingRuntime(fixture.runtime) })).rejects.toMatchObject({ code: "billing_request_conflict" });
    await expect(processPaymentFact({ fact: { ...fixture.fact, quantity: 2 }, runtime: createTestBillingRuntime(fixture.runtime) })).rejects.toMatchObject({ code: "billing_provider_object_mismatch" });
    await expect(processPaymentFact({ fact: { ...fixture.fact, accountId: "acct_other" }, runtime: createTestBillingRuntime(fixture.runtime) })).rejects.toMatchObject({ code: "billing_purchase_not_found" });
  });

  test("old purchased revision renews under original recipe after new sale revision", async () => {
    const fixture = await purchaseFixture();
    const original = document();
    const originalCredit = original.packages[0].effects[0];
    if (originalCredit.kind !== "credit_grant") {
      throw new Error("expected credit fixture");
    }
    const newer: CatalogDocument = { ...original, packages: [...original.packages, { ...original.packages[0], revision: 2, effects: [{ ...originalCredit, amount: 99 }] }],
      products: [...original.products, { ...original.products[0], revision: 2, packages: [{ ...PACKAGE, revision: 2 }] }], sales: [{ id: "annual", product: { ...PRODUCT, revision: 2 } }] };
    fixture.runtime.registry = createCatalogRegistry(newer);
    await processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) });
    fixture.runtime.now = END;
    await processPaymentFact({ fact: { ...fixture.fact, eventId: "renewal", objectId: "renewal-line", coverageKey: "renewal", coverageStart: END, coverageEnd: Date.UTC(2028, 0, 31) }, runtime: createTestBillingRuntime(fixture.runtime) });
    const grants = (await fixture.ledger.listGrants({ target: fixture.target })).items;
    expect(grants.every((grant) => grant.amount === 10 && grant.packageRef.revision === 1)).toBe(true);
  });

  test("admin preview and execution use identical effects and exact parameter receipts", async () => {
    const fixture = await purchaseFixture();
    const input = manualInput(fixture);
    const preview = previewGrant({ ...input, runtime: createTestBillingRuntime(fixture.runtime) });
    const result = await grantPackage({ ...input, runtime: createTestBillingRuntime(fixture.runtime) });
    expect(result.fulfillments.map((item) => item.effect)).toEqual(preview.effects);
    expect(result.fulfillments[0].status).toBe("succeeded");
    expect((await grantPackage({ ...input, runtime: createTestBillingRuntime(fixture.runtime) })).fulfillments[0].id).toBe(result.fulfillments[0].id);
    await expect(grantPackage({ ...input, expiresAt: END - 1, runtime: createTestBillingRuntime(fixture.runtime) })).rejects.toMatchObject({ code: "billing_request_conflict" });
  });

  test("blocked attempt retains history and retries the original effect after rule recovery", async () => {
    const fixture = await purchaseFixture();
    const result = await grantPackage({ ...manualInput(fixture), runtime: createTestBillingRuntime(fixture.runtime) });
    const record = result.fulfillments[0];
    const { db } = createTestBillingContext(createTestBillingRuntime(fixture.runtime));
    await db.update(billingFulfillmentTable).set({ status: "pending" }).where(eq(billingFulfillmentTable.id, record.id));
    const registry = fixture.runtime.registry;
    fixture.runtime.registry = { ...registry, getWallet() { throw new Error("catalog_unknown_definition"); } };
    fixture.runtime.now = START + 1;
    const blocked = await retryFulfillment({ workspaceId: fixture.target.workspaceId, fulfillmentId: record.id, actorId: "staff", reason: "recover", requestKey: "blocked-attempt", runtime: createTestBillingRuntime(fixture.runtime) });
    expect(blocked.status).toBe("blocked");
    fixture.runtime.registry = registry;
    fixture.runtime.now = START + 2;
    const recovered = await retryFulfillment({ workspaceId: fixture.target.workspaceId, fulfillmentId: record.id, actorId: "staff", reason: "recovered-rule", requestKey: "recovered-attempt", runtime: createTestBillingRuntime(fixture.runtime) });
    expect(recovered.status).toBe("succeeded");
    expect(recovered.attempts.map((attempt) => attempt.outcome)).toEqual(["succeeded", "blocked", "succeeded"]);
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toHaveLength(1);
  });

  test("interrupted processing recovers a committed ledger effect without issuing twice", async () => {
    const fixture = await purchaseFixture();
    const result = await processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) });
    const record = result.fulfillments[0];
    const { db } = createTestBillingContext(createTestBillingRuntime(fixture.runtime));
    await db.update(billingFulfillmentTable).set({ status: "processing", grantId: null }).where(eq(billingFulfillmentTable.id, record.id));
    await ensureDueGrants({ target: fixture.target, runtime: createTestBillingRuntime(fixture.runtime) });
    expect((await getFulfillment({ workspaceId: fixture.target.workspaceId, fulfillmentId: record.id, runtime: createTestBillingRuntime(fixture.runtime) }))?.status).toBe("succeeded");
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toHaveLength(1);
  });

  test("refund keeps spent and held funds and original paid receipt history", async () => {
    const fixture = await purchaseFixture();
    await processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) });
    const command = { target: fixture.target, actor: { kind: "user", id: fixture.checkoutInput.actorId } as const, reason: "trusted-task", correlationId: "task" };
    const reserved = await fixture.ledger.reserve({ ...command, requestKey: "reserve", businessOperation: "task", meter: { id: "meter", revision: 1 }, upperBound: 4, charges: [{ kind: "credit", definition: WALLET, unit: "credit", amount: 4 }] });
    expect(reserved.ok).toBe(true);
    const reversal = await processPaymentFact({ fact: fixture.refundFact, runtime: createTestBillingRuntime(fixture.runtime) });
    expect(reversal.status).toBe("reversed");
    const bucket = (await fixture.ledger.listBuckets({ target: fixture.target })).items[0];
    expect(bucket).toMatchObject({ available: 0, held: 4, reversed: 6, revoked: true });
    if (!reserved.ok) {
      throw new Error("reservation missing");
    }
    const settled = await fixture.ledger.commit({ ...command, requestKey: "settle", operationId: reserved.value.operationId, actualUsage: 3, evidence: "execution-receipt", charges: [{ kind: "credit", definition: WALLET, unit: "credit", amount: 3 }] });
    expect(settled.ok).toBe(true);
    const receipts = await createTestBillingContext(createTestBillingRuntime(fixture.runtime)).db.select().from(billingPaymentFactTable).where(eq(billingPaymentFactTable.purchaseId, fixture.purchaseId));
    expect(receipts.map((row) => row.status).sort()).toEqual(["paid", "refunded"]);
    expect(receipts.find((row) => row.status === "refunded")?.fact).toEqual(fixture.refundFact);
    await processPaymentFact({ fact: { ...fixture.fact, eventId: "late-paid" }, runtime: createTestBillingRuntime(fixture.runtime) });
    expect((await fixture.ledger.listBuckets({ target: fixture.target })).items).toHaveLength(1);
  });

  test("durable paid facts recover missing plans and scheduled annual cycles", async () => {
    const fixture = await purchaseFixture();
    const registry = fixture.runtime.registry;
    fixture.runtime.registry = { ...registry, getPackage() { throw new Error("catalog_unknown_definition"); } };
    expect((await processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) })).status).toBe("blocked");
    fixture.runtime.registry = registry;
    fixture.runtime.now = START + 300_001;
    await recoverPaidPurchases({ runtime: createTestBillingRuntime(fixture.runtime) });
    const records = await createTestBillingContext(createTestBillingRuntime(fixture.runtime)).db.select().from(billingFulfillmentTable).where(and(eq(billingFulfillmentTable.sourceId, fixture.purchaseId), eq(billingFulfillmentTable.status, "scheduled")));
    expect(records).toHaveLength(11);
  });

  test("cancellation ends access and future cycles while preserving purchased credits", async () => {
    const fixture = await purchaseFixture();
    await processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) });
    fixture.runtime.now = START + 1000;
    await processPaymentFact({ fact: { ...fixture.fact, eventId: "cancel", objectId: "sub-cancel", status: "canceled", coverageEnd: START + 1000, occurredAt: START + 1000 }, runtime: createTestBillingRuntime(fixture.runtime) });
    fixture.runtime.now = Date.UTC(2026, 2, 31);
    await ensureDueGrants({ target: fixture.target, runtime: createTestBillingRuntime(fixture.runtime) });
    const grants = (await fixture.ledger.listGrants({ target: fixture.target })).items;
    expect(grants).toHaveLength(1);
    expect(grants[0].revokedAt).toBeNull();
    expect(grants[0].expiresAt).toBe(Date.UTC(2026, 1, 28));
  });

  test("racing paid and refund projectors cannot restore reversed funds", async () => {
    const fixture = await purchaseFixture();
    await processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) });
    expect((await fixture.ledger.listBuckets({ target: fixture.target })).items).toHaveLength(1);
    await Promise.all([
      processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) }),
      processPaymentFact({ fact: { ...fixture.refundFact, eventId: "racing-refund", objectId: "racing-charge" }, runtime: createTestBillingRuntime(fixture.runtime) }),
    ]);
    const buckets = (await fixture.ledger.listBuckets({ target: fixture.target })).items;
    expect(buckets).toHaveLength(1);
    expect(buckets.every((bucket) => bucket.available === 0 && bucket.held === 0)).toBe(true);
    const facts = await createTestBillingContext(createTestBillingRuntime(fixture.runtime)).db.select().from(billingPaymentFactTable).where(eq(billingPaymentFactTable.purchaseId, fixture.purchaseId));
    expect(facts.map((fact) => fact.status).sort()).toEqual(["paid", "refunded"]);
    const replay = await startCheckout({ ...fixture.checkoutInput, runtime: createTestBillingRuntime(fixture.runtime) });
    expect(replay.payment).toBe("refunded");
  });

  test("request recovery fulfills only the exact resource target", async () => {
    const fixture = await purchaseFixture();
    const original = document();
    fixture.runtime.registry = createCatalogRegistry({ ...original, wallets: original.wallets.map((wallet) => ({ ...wallet, scope: { kind: "resource", resourceType: "project" } })) });
    const first = { ...fixture.target, resource: { kind: "project", id: "first" } };
    const second = { ...fixture.target, resource: { kind: "project", id: "second" } };
    const input = { ...manualInput(fixture), startsAt: NEXT_MONTH, expiresAt: END, runtime: fixture.runtime };
    await grantPackage({ ...input, target: first, runtime: createTestBillingRuntime(input.runtime)});
    const other = await grantPackage({ ...input, target: second, runtime: createTestBillingRuntime(input.runtime)});
    fixture.runtime.now = NEXT_MONTH;
    expect(await ensureDueGrants({ target: first, runtime: createTestBillingRuntime(fixture.runtime) })).toBe(1);
    expect((await fixture.ledger.getBalanceSummary({ target: first }))[0].available).toBe(10);
    expect(await fixture.ledger.getBalanceSummary({ target: second })).toEqual([]);
    expect((await getFulfillment({ workspaceId: fixture.target.workspaceId, fulfillmentId: other.fulfillments[0].id, runtime: createTestBillingRuntime(fixture.runtime) }))?.status).toBe("scheduled");
    expect(await ensureDueGrants({ target: fixture.target, runtime: createTestBillingRuntime(fixture.runtime) })).toBe(0);
    expect(await ensureDueGrants({ target: second, runtime: createTestBillingRuntime(fixture.runtime) })).toBe(1);
  });

  test("quota anniversary uses original Jan31 and canonical overlapping calendar periods", async () => {
    const fixture = await purchaseFixture();
    const quota = { id: "calls", revision: 1 };
    const original = document();
    const quotaDocument: CatalogDocument = { ...original,
      entitlements: [{ ...quota, name: "Calls", kind: "period_quota", scope: { kind: "workspace" }, unit: { id: "call", maximum: 1000 }, period: { interval: "month", anchor: "subscription_start" }, combination: "max_base_plus_sum" }],
      packages: [{ ...PACKAGE, name: "Calls", kind: "package", effects: [{ id: "calls", kind: "period_quota", entitlement: quota, mode: "base", amount: 10, validity: "grant_window" }] }] };
    fixture.runtime.registry = createCatalogRegistry(quotaDocument);
    const anniversaryInput = { ...manualInput(fixture), expiresAt: Date.UTC(2026, 2, 31), runtime: fixture.runtime };
    const promised = await grantPackage({ ...anniversaryInput, runtime: createTestBillingRuntime(anniversaryInput.runtime) });
    expect(promised.fulfillments.map((item) => ({ status: item.status, period: item.effect.quotaPeriod }))).toEqual([
      { status: "succeeded", period: { start: START, end: NEXT_MONTH } },
      { status: "scheduled", period: { start: NEXT_MONTH, end: Date.UTC(2026, 2, 31) } },
    ]);
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toHaveLength(1);
    fixture.runtime.now = NEXT_MONTH;
    await ensureDueGrants({ target: fixture.target, runtime: createTestBillingRuntime(fixture.runtime) });
    const anniversary = (await fixture.ledger.listGrants({ target: fixture.target })).items;
    expect(anniversary.map((grant) => grant.period).sort((first, second) => first!.start - second!.start)).toEqual([
      { start: START, end: Date.UTC(2026, 1, 28) }, { start: Date.UTC(2026, 1, 28), end: Date.UTC(2026, 2, 31) },
    ]);
    await grantPackage({ ...anniversaryInput, runtime: createTestBillingRuntime(anniversaryInput.runtime) });
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toHaveLength(2);
    const calendar: CatalogDocument = { ...quotaDocument,
      entitlements: [{ ...quotaDocument.entitlements[0], kind: "period_quota", unit: { id: "call", maximum: 1000 }, period: { interval: "month", anchor: "calendar_utc" }, combination: "max_base_plus_sum" }],
      packages: [...quotaDocument.packages, { id: "extra", revision: 1, name: "Extra", kind: "package", effects: [{ id: "extra", kind: "period_quota", entitlement: quota, mode: "add", amount: 3, validity: "grant_window" }] }] };
    fixture.runtime.registry = createCatalogRegistry(calendar);
    const target = { workspaceId: crypto.randomUUID() };
    fixture.runtime.now = Date.UTC(2026, 1, 15);
    await grantPackage({ ...manualInput(fixture), target, startsAt: Date.UTC(2026, 1, 1), expiresAt: Date.UTC(2026, 2, 1), runtime: createTestBillingRuntime(fixture.runtime) });
    await grantPackage({ ...manualInput(fixture), target, requestKey: "extra", packageRef: { id: "extra", revision: 1 }, startsAt: Date.UTC(2026, 1, 10), expiresAt: Date.UTC(2026, 1, 20), runtime: createTestBillingRuntime(fixture.runtime) });
    const summary = await fixture.ledger.getBalanceSummary({ target });
    expect(summary).toHaveLength(1);
    expect(summary[0]).toMatchObject({ available: 13, period: { start: Date.UTC(2026, 1, 1), end: Date.UTC(2026, 2, 1) } });
  });
});

describe("PB-BIL-ONCE: original once occurrence on real D1 with trusted adapter facts", () => {
  test("renewal refund and reordered paid recovery preserve the original never-expiring once asset", async () => {
    const fixture = await purchaseFixture({ onceExpiry: { kind: "never" } });
    const first = await processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) });
    const once = originalOnce({ fixture, fulfillments: first.fulfillments });
    const original = await creditEvidence({ fixture, fulfillment: once });
    expect(original.bucket).toMatchObject({ available: 10, held: 0, consumed: 0, expired: 0, reversed: 0, expiresAt: null, revoked: false });
    const renewal = renewalFact(fixture);
    fixture.runtime.now = NEXT_MONTH;
    const renewed = await processPaymentFact({ fact: renewal, runtime: createTestBillingRuntime(fixture.runtime) });
    expect(renewed.fulfillments.map((item) => item.effect.effect.id)).toEqual(["monthly-credit"]);
    const recurring = renewed.fulfillments[0];
    const renewalRefund = refundFact({ fixture, paid: renewal });
    const reversed = await processPaymentFact({ fact: renewalRefund, runtime: createTestBillingRuntime(fixture.runtime) });
    expect(reversed.status).toBe("reversed");
    expect(reversed.fulfillments.map((item) => item.id)).toEqual([recurring.id]);
    expect((await creditEvidence({ fixture, fulfillment: recurring })).bucket)
      .toMatchObject({ available: 0, held: 0, consumed: 0, expired: 0, reversed: 10, revoked: true });
    await processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) });
    await processPaymentFact({ fact: renewal, runtime: createTestBillingRuntime(fixture.runtime) });
    expect(await ensureDueGrants({ target: fixture.target, runtime: createTestBillingRuntime(fixture.runtime) })).toBe(0);
    expect(await recoverPaidPurchases({ target: fixture.target, runtime: createTestBillingRuntime(fixture.runtime) })).toBe(0);
    expect(await creditEvidence({ fixture, fulfillment: once })).toEqual(original);
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items.filter((grant) => grant.effectId === ONCE_EFFECT))
      .toEqual([expect.objectContaining({ grantId: once.grantId, sourceKey: once.effect.key })]);
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0]).toMatchObject({ available: 10, held: 0, consumed: 0 });
    await paymentEvidence({ fixture, facts: [fixture.fact, renewal, renewalRefund] });
  });

  test("seven-day once expiry and late original refund survive renewal, exact boundaries and terminal recovery", async () => {
    const fixture = await purchaseFixture({ onceExpiry: { kind: "after_days", days: ONCE_DAYS } });
    const first = await processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) });
    const once = originalOnce({ fixture, fulfillments: first.fulfillments });
    const original = await creditEvidence({ fixture, fulfillment: once });
    const expiresAt = START + ONCE_DAYS * DAY_MS;
    for (const offset of [-1, 0, 1]) {
      fixture.runtime.now = expiresAt + offset;
      expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0])
        .toMatchObject({ available: offset < 0 ? 20 : 10, nextExpiry: offset < 0 ? expiresAt : NEXT_MONTH });
      // Summary hides expired spendability without rewriting an unswept raw bucket.
      expect(await creditEvidence({ fixture, fulfillment: once })).toEqual(original);
    }
    const renewal = renewalFact(fixture);
    fixture.runtime.now = NEXT_MONTH;
    const renewed = await processPaymentFact({ fact: renewal, runtime: createTestBillingRuntime(fixture.runtime) });
    expect(renewed.fulfillments.map((item) => item.effect.effect.id)).toEqual(["monthly-credit"]);
    expect(await creditEvidence({ fixture, fulfillment: once })).toEqual(original);
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0]).toMatchObject({ available: 10, nextExpiry: renewal.coverageEnd });
    fixture.runtime.now = NEXT_MONTH + 1;
    const originalRefund = { ...fixture.refundFact, occurredAt: fixture.runtime.now };
    expect((await processPaymentFact({ fact: originalRefund, runtime: createTestBillingRuntime(fixture.runtime) })).status).toBe("reversed");
    const closed = await creditEvidence({ fixture, fulfillment: once });
    // Coverage refund reverses the unswept raw balance; expiry already excluded it from spendability.
    expect(closed.bucket).toMatchObject({ bucketId: original.bucket.bucketId, grantId: once.grantId,
      available: 0, held: 0, consumed: 0, expired: 0, reversed: 10, expiresAt, revoked: true });
    expect(closed.grant).toMatchObject({ grantId: once.grantId, startsAt: START, expiresAt, revokedAt: fixture.runtime.now });
    for (const paid of [renewal, fixture.fact, fixture.fact, renewal]) {
      await processPaymentFact({ fact: paid, runtime: createTestBillingRuntime(fixture.runtime) });
    }
    expect((await retryFulfillment({ workspaceId: fixture.target.workspaceId, fulfillmentId: once.id,
      actorId: fixture.checkoutInput.actorId, reason: "once-expiry-recovery", requestKey: "once-expiry-recovery", runtime: createTestBillingRuntime(fixture.runtime) })).status).toBe("canceled");
    expect(await ensureDueGrants({ target: fixture.target, runtime: createTestBillingRuntime(fixture.runtime) })).toBe(0);
    expect(await recoverPaidPurchases({ target: fixture.target, runtime: createTestBillingRuntime(fixture.runtime) })).toBe(0);
    expect(await creditEvidence({ fixture, fulfillment: once })).toEqual(closed);
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items.filter((grant) => grant.effectId === ONCE_EFFECT))
      .toEqual([expect.objectContaining({ grantId: once.grantId, sourceKey: once.effect.key })]);
    expect((await creditEvidence({ fixture, fulfillment: renewed.fulfillments[0] })).bucket)
      .toMatchObject({ available: 10, held: 0, consumed: 0, expired: 0, reversed: 0, revoked: false });
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0]).toMatchObject({ available: 10, held: 0, consumed: 0 });
    await paymentEvidence({ fixture, facts: [fixture.fact, renewal, originalRefund] });
  });

  test("original full refund before paid proof closes once permanently while late delivery retains renewal assets", async () => {
    const fixture = await purchaseFixture({ onceExpiry: { kind: "never" } });
    const early = await processPaymentFact({ fact: fixture.refundFact, runtime: createTestBillingRuntime(fixture.runtime) });
    expect(early).toMatchObject({ status: "reversed", fulfillments: [] });
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toEqual([]);
    const renewal = renewalFact(fixture);
    fixture.runtime.now = NEXT_MONTH;
    const renewed = await processPaymentFact({ fact: renewal, runtime: createTestBillingRuntime(fixture.runtime) });
    expect(renewed.fulfillments.map((item) => item.effect.effect.id)).toEqual(["monthly-credit"]);
    const live = await creditEvidence({ fixture, fulfillment: renewed.fulfillments[0] });
    const late = await processPaymentFact({ fact: fixture.fact, runtime: createTestBillingRuntime(fixture.runtime) });
    const once = originalOnce({ fixture, fulfillments: late.fulfillments });
    expect(once).toMatchObject({ status: "canceled", grantId: null, effect: { startsAt: START, expiresAt: null, periodEnd: NEXT_MONTH } });
    const closed = await getFulfillment({ workspaceId: fixture.target.workspaceId, fulfillmentId: once.id, runtime: createTestBillingRuntime(fixture.runtime) });
    expect(closed).toMatchObject({ id: once.id, status: "canceled", grantId: null, effect: once.effect });
    for (const fact of [fixture.fact, renewal, fixture.refundFact]) {
      await processPaymentFact({ fact, runtime: createTestBillingRuntime(fixture.runtime) });
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      expect(await ensureDueGrants({ target: fixture.target, runtime: createTestBillingRuntime(fixture.runtime) })).toBe(0);
      expect(await recoverPaidPurchases({ target: fixture.target, runtime: createTestBillingRuntime(fixture.runtime) })).toBe(0);
    }
    expect((await retryFulfillment({ workspaceId: fixture.target.workspaceId, fulfillmentId: once.id,
      actorId: fixture.checkoutInput.actorId, reason: "once-late-original", requestKey: "once-late-original", runtime: createTestBillingRuntime(fixture.runtime) })).status).toBe("canceled");
    const { db } = createTestBillingContext(createTestBillingRuntime(fixture.runtime));
    const [sources, grants, buckets, entries, events] = await Promise.all([
      db.select().from(billingSourceTable).where(and(eq(billingSourceTable.scopeKey, targetKey(fixture.target)), eq(billingSourceTable.sourceKey, once.effect.key))),
      fixture.ledger.listGrants({ target: fixture.target, limit: 100 }), fixture.ledger.listBuckets({ target: fixture.target, limit: 100 }),
      fixture.ledger.listLedger({ target: fixture.target, limit: 100 }), fixture.ledger.listEvents({ target: fixture.target, limit: 100 }),
    ]);
    expect(sources).toEqual([]);
    for (const page of [grants, buckets, entries, events]) {
      expect(page.nextCursor).toBeNull();
    }
    expect(grants.items).toEqual([expect.objectContaining({ grantId: live.grant.grantId, sourceKey: live.source.sourceKey, effectId: "monthly-credit" })]);
    expect(buckets.items).toEqual([live.bucket]);
    expect(entries.items).toEqual(live.entries);
    expect(events.items.filter((event) => event.sourceKey === once.effect.key && event.type === "credits.granted")).toEqual([]);
    expect(await creditEvidence({ fixture, fulfillment: renewed.fulfillments[0] })).toEqual(live);
    expect(await getFulfillment({ workspaceId: fixture.target.workspaceId, fulfillmentId: once.id, runtime: createTestBillingRuntime(fixture.runtime) })).toEqual(closed);
    await paymentEvidence({ fixture, facts: [fixture.refundFact, renewal, fixture.fact] });
  });
});

function document(onceExpiry?: OnceExpiry): CatalogDocument {
  return { schemaVersion: 1, entitlements: [], wallets: [{ ...WALLET, name: "Credits", kind: "credit_wallet", scope: { kind: "workspace" }, unit: { id: "credit", maximum: 1_000_000 }, consumption: "earliest_expiry_first" }],
    packages: [{ ...PACKAGE, name: "Monthly allowance", kind: "package", effects: [
      ...(onceExpiry ? [{ id: ONCE_EFFECT, kind: "credit_grant" as const, wallet: WALLET, amount: 10,
        schedule: { kind: "payment_once" as const }, eligibility: "paid_coverage" as const, expiry: onceExpiry }] : []),
      { id: "monthly-credit", kind: "credit_grant", wallet: WALLET, amount: 10, schedule: { kind: "recurring", interval: "month", anchor: "subscription_start" }, eligibility: "paid_coverage", expiry: { kind: "grant_period_end" } },
    ] }], products: [{ ...PRODUCT, name: "Annual coverage", kind: "subscription",
      price: onceExpiry ? { amountMinor: 100, currency: "usd", interval: "month" } : { amountMinor: 1200, currency: "usd", interval: "year" },
      packages: [PACKAGE], meters: [], maximumQuantity: 5 }], meters: [], sales: [{ id: "annual", product: PRODUCT }] };
}

async function purchaseFixture({ onceExpiry }: { onceExpiry?: OnceExpiry } = {}) {
  const registry = createCatalogRegistry(document(onceExpiry));
  const { db } = createTestBillingContext(createTestBillingRuntime({ database: env.D1_DB, registry, now: START }));
  const [user] = await db.insert(userTable).values({
    email: `billing-fulfillment-${crypto.randomUUID()}@example.invalid`,
    emailVerified: true, emailVerifiedAt: new Date(START), bannedAt: null, createdAt: new Date(START),
  }).returning();
  const [team] = await db.insert(teamTable).values({
    name: "Billing fulfillment fixture", slug: crypto.randomUUID(),
    personalOwnerId: user.id, createdAt: new Date(START),
  }).returning();
  await db.insert(teamMembershipTable).values({
    teamId: team.id, userId: user.id, roleId: SYSTEM_ROLES_ENUM.OWNER,
    isSystemRole: 1, isActive: 1, joinedAt: new Date(START),
  });
  const target = { workspaceId: team.id };
  const scope = { ...SCOPE, accountId: `acct_${target.workspaceId}` };
  const binding: PaymentBinding = { ...scope, productRef: PRODUCT, productId: "prod_fixture", priceId: "price_fixture", verifiedPrice: registry.getProduct(PRODUCT).price };
  const provider: CheckoutProvider = { scope, async createCheckout({ purchase }) { return { sessionId: `cs_${purchase.id}`, url: "https://checkout.example/fixture", customerId: `cus_${purchase.id}`, subscriptionId: `sub_${purchase.id}`, subscriptionItemId: "si_fixture" }; } };
  const runtime: CommerceRuntime = createTestBillingRuntime({ database: env.D1_DB, registry, bindings: [binding], provider, now: START });
  const checkoutInput = { target, productRef: PRODUCT, quantity: 1, actorId: user.id, requestKey: "checkout", returnUrl: "https://app.example/billing" };
  const checkout = await startCheckout({ ...checkoutInput, runtime: createTestBillingRuntime(runtime) });
  const fact: PaymentFact = { ...scope, eventId: "paid", objectId: "line", customerId: checkout.purchase.customerId!, checkoutSessionId: checkout.purchase.checkoutSessionId!, subscriptionId: checkout.purchase.subscriptionId!, subscriptionItemId: "si_fixture",
    paymentIntentId: `pi_${checkout.purchase.id}`, chargeId: `ch_${checkout.purchase.id}`,
    ...(onceExpiry ? { invoiceId: `in_original_${checkout.purchase.id}` } : {}),
    productId: binding.productId, priceId: binding.priceId, coverageKey: checkout.purchase.id, quantity: 1, status: "paid", coverageStart: START,
    coverageEnd: onceExpiry ? NEXT_MONTH : END, anchor: START, occurredAt: START };
  // Synthetic trusted-adapter evidence of fully captured/refunded cash; a bare refund status only authorizes review.
  const refundFact: PaymentFact = { ...fact, eventId: "refund", objectId: "refund-id", status: "refunded",
    reversal: { amountMinor: onceExpiry ? 100 : 1200, totalMinor: onceExpiry ? 100 : 1200, requiresReview: false } };
  return { target, runtime, fact, refundFact, checkoutInput, purchaseId: checkout.purchase.id, ledger: createTestBillingLedger({ database: env.D1_DB, now: () => runtime.now }) };
}

function manualInput(fixture: Awaited<ReturnType<typeof purchaseFixture>>) {
  return { target: fixture.target, packageRef: PACKAGE, startsAt: START, expiresAt: Date.UTC(2026, 1, 28), actorId: "staff", reason: "support_credit", requestKey: "manual" };
}

function renewalFact(fixture: PurchaseFixture): PaymentFact {
  return { ...fixture.fact, eventId: "renewal-paid", objectId: "renewal-line", invoiceId: `in_renewal_${fixture.purchaseId}`,
    paymentIntentId: `pi_renewal_${fixture.purchaseId}`, chargeId: `ch_renewal_${fixture.purchaseId}`,
    coverageKey: `renewal:${fixture.purchaseId}`, coverageStart: NEXT_MONTH, coverageEnd: Date.UTC(2026, 2, 31), occurredAt: NEXT_MONTH };
}

function refundFact({ fixture, paid }: { fixture: PurchaseFixture; paid: PaymentFact }): PaymentFact {
  return { ...paid, eventId: `refund:${paid.eventId}`, objectId: `refund:${paid.objectId}`, status: "refunded", reversal: fixture.refundFact.reversal };
}

function originalOnce({ fixture, fulfillments }: { fixture: PurchaseFixture; fulfillments: Fulfillment[] }): Fulfillment {
  const selected = fulfillments.filter((item) => item.effect.effect.id === ONCE_EFFECT);
  expect(selected).toHaveLength(1);
  expect(selected[0].effect).toMatchObject({ key: JSON.stringify([fixture.purchaseId, fixture.target, PACKAGE, ONCE_EFFECT, "once"]),
    sourceKind: "purchase", sourceId: fixture.purchaseId, target: fixture.target, packageRef: PACKAGE, startsAt: START, periodEnd: NEXT_MONTH });
  return selected[0];
}

async function creditEvidence({ fixture, fulfillment }: { fixture: PurchaseFixture; fulfillment: Fulfillment }) {
  const { db } = createTestBillingContext(createTestBillingRuntime(fixture.runtime));
  const scopeKey = targetKey(fixture.target);
  const [stored, sources, grants, buckets, ledger, events] = await Promise.all([
    getFulfillment({ workspaceId: fixture.target.workspaceId, fulfillmentId: fulfillment.id, runtime: createTestBillingRuntime(fixture.runtime) }),
    db.select().from(billingSourceTable).where(and(eq(billingSourceTable.scopeKey, scopeKey), eq(billingSourceTable.sourceKey, fulfillment.effect.key))),
    db.select().from(billingGrantTable).where(and(eq(billingGrantTable.scopeKey, scopeKey), eq(billingGrantTable.sourceKey, fulfillment.effect.key))),
    fixture.ledger.listBuckets({ target: fixture.target, limit: 100 }), fixture.ledger.listLedger({ target: fixture.target, limit: 100 }),
    fixture.ledger.listEvents({ target: fixture.target, limit: 100 }),
  ]);
  expect(stored).toMatchObject({ id: fulfillment.id, sourceId: fixture.purchaseId, effect: fulfillment.effect });
  expect(sources).toHaveLength(1);
  expect(sources[0]).toMatchObject({ scopeKey, workspaceId: fixture.target.workspaceId, sourceKind: "purchase", sourceId: fixture.purchaseId, sourceKey: fulfillment.effect.key });
  expect(grants).toHaveLength(1);
  const grant = grants[0];
  expect(grant).toMatchObject({ grantId: stored?.grantId, sourceRecordId: sources[0].sourceRecordId, sourceKey: fulfillment.effect.key,
    sourceId: fixture.purchaseId, sourceKind: "purchase", scopeKey, workspaceId: fixture.target.workspaceId,
    effectId: fulfillment.effect.effect.id, packageId: PACKAGE.id, packageRevision: PACKAGE.revision,
    definitionId: WALLET.id, definitionRevision: WALLET.revision, unit: "credit", amount: 10,
    startsAt: fulfillment.effect.startsAt, expiresAt: fulfillment.effect.expiresAt });
  for (const page of [buckets, ledger, events]) {
    expect(page.nextCursor).toBeNull();
  }
  const selected = buckets.items.filter((bucket) => bucket.grantId === grant.grantId);
  expect(selected).toHaveLength(1);
  const bucket = selected[0];
  expect(bucket).toMatchObject({ grantId: grant.grantId, kind: "credit", definition: WALLET, unit: grant.unit,
    startsAt: grant.startsAt, expiresAt: grant.expiresAt });
  const entries = ledger.items.filter((entry) => entry.bucketId === bucket.bucketId);
  expect(entries.length).toBeGreaterThan(0);
  expect([bucket.available, bucket.held, bucket.consumed, bucket.expired, bucket.reversed].reduce((sum, amount) => sum + amount, 0)).toBe(grant.amount);
  for (const [amount, delta] of [["available", "availableDelta"], ["held", "heldDelta"], ["consumed", "consumedDelta"], ["expired", "expiredDelta"], ["reversed", "reversedDelta"]] as const) {
    expect(bucket[amount]).toBe(entries.reduce((sum, entry) => sum + entry[delta], 0));
  }
  for (const entry of entries) {
    expect(events.items.find((event) => event.eventId === entry.eventId)?.target).toEqual(fixture.target);
  }
  const issued = events.items.filter((event) => event.grantId === grant.grantId && event.type === "credits.granted");
  expect(issued).toEqual([expect.objectContaining({ fulfillmentId: fulfillment.id, sourceId: fixture.purchaseId,
    sourceKey: fulfillment.effect.key, target: fixture.target, grantId: grant.grantId })]);
  return { fulfillment: stored, source: sources[0], grant, bucket, entries };
}

async function paymentEvidence({ fixture, facts }: { fixture: PurchaseFixture; facts: PaymentFact[] }) {
  const rows = await createTestBillingContext(createTestBillingRuntime(fixture.runtime)).db.select().from(billingPaymentFactTable).where(eq(billingPaymentFactTable.purchaseId, fixture.purchaseId));
  expect(rows).toHaveLength(facts.length);
  for (const fact of facts) {
    const matching = rows.filter((row) => row.eventId === fact.eventId && row.objectId === fact.objectId);
    expect(matching).toEqual([expect.objectContaining({ purchaseId: fixture.purchaseId, provider: fact.provider, accountId: fact.accountId, providerMode: fact.mode,
      coverageKey: fact.coverageKey, coverageStart: fact.coverageStart, coverageEnd: fact.coverageEnd, anchor: START, status: fact.status, fact })]);
    expect(matching[0].processedAt).not.toBeNull();
  }
}

type OnceExpiry = Exclude<GrantExpiry, { kind: "grant_period_end" }>;
type PurchaseFixture = Awaited<ReturnType<typeof purchaseFixture>>;
