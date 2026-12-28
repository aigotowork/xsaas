import { createTestBillingLedger } from "@xsaas/app/tests/fixtures/billing-ledger.ts";
import { createTestBillingContext, createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Exercise original once-credit delivery and coverage reversals through native services on unit SQLite; real D1 is separate. */
import { afterEach, expect, test, vi } from "vitest";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { billingBalanceTable, billingBucketTable, billingCommerceRequestTable, billingEventTable, billingFulfillmentAttemptTable, billingFulfillmentTable, billingGrantTable, billingLedgerTable, billingPaymentFactTable, billingPurchaseTable, billingReceiptTable, billingSourceTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { createSqliteD1 } from "@xsaas/app/tests/fixtures/sqlite-d1.ts";
import type { GrantExpiry } from "../catalog/contracts";
import { createCatalogRegistry } from "../catalog/registry";
import { targetFields } from "../ledger/index";
import { canonical } from "../ledger/values";
import { ensureDueGrants, ensureEffect, retryFulfillment } from "../fulfillment/service";
import { processPaymentFact } from "./payments";
import type { CommerceRuntime } from "./runtime";
import type { PaymentFact } from "./contracts";

vi.mock("server-only", () => ({}));

const START = Date.UTC(2026, 0, 31);
const NEXT = Date.UTC(2026, 1, 28);
const END = Date.UTC(2026, 2, 31);
const WALLET = { id: "once-renewal-credit", revision: 1 };
const PACKAGE = { id: "once-renewal-package", revision: 1 };
const PRODUCT = { id: "once-renewal-product", revision: 1 };
const EXPIRIES: OnceExpiry[] = [{ kind: "never" }, { kind: "after_days", days: 7 }];
const adapters: ReturnType<typeof createSqliteD1>[] = [];

afterEach(() => {
  for (const adapter of adapters.splice(0)) {
    adapter.sqlite.close();
  }
});

test.each(EXPIRIES)("$kind once credit retains its original snapshot across an actual second paid invoice", async (expiry) => {
  const fixture = await context(expiry);
  const original = await processPaymentFact({ fact: fixture.original, runtime: createTestBillingRuntime(fixture.runtime) });
  const once = original.fulfillments.find((item) => item.effect.effect.id === "once")!;
  expect(once.effect).toMatchObject({ startsAt: START, periodEnd: NEXT,
    expiresAt: expiry.kind === "never" ? null : START + 7 * 86_400_000 });
  fixture.runtime.now = NEXT;
  const renewal = await processPaymentFact({ fact: fixture.renewal, runtime: createTestBillingRuntime(fixture.runtime) });
  expect(renewal.status).toBe("fulfilled");
  expect(renewal.fulfillments.map((item) => item.effect.effect.id)).toEqual(["recurring"]);
  expect((await processPaymentFact({ fact: fixture.original, runtime: createTestBillingRuntime(fixture.runtime) })).fulfillments
    .find((item) => item.effect.effect.id === "once")).toEqual(once);
  expect((await fixture.ledger.listGrants({ target: fixture.target })).items.filter((item) => item.effectId === "once"))
    .toEqual([expect.objectContaining({ grantId: once.grantId, startsAt: START, expiresAt: once.effect.expiresAt, amount: 10 })]);
});

test.each(EXPIRIES)("$kind renewal arriving first cannot pay for an inferred original once occurrence", async (expiry) => {
  const fixture = await context(expiry);
  fixture.runtime.now = NEXT;
  const renewal = await processPaymentFact({ fact: fixture.renewal, runtime: createTestBillingRuntime(fixture.runtime) });
  expect(renewal.fulfillments.map((item) => item.effect.effect.id)).toEqual(["recurring"]);
  expect((await fixture.ledger.listGrants({ target: fixture.target })).items.filter((item) => item.effectId === "once")).toEqual([]);
  const original = await processPaymentFact({ fact: fixture.original, runtime: createTestBillingRuntime(fixture.runtime) });
  expect(original.fulfillments.find((item) => item.effect.effect.id === "once")?.effect.startsAt).toBe(START);
  expect((await fixture.ledger.listGrants({ target: fixture.target })).items.filter((item) => item.effectId === "once"))
    .toEqual([expect.objectContaining({ startsAt: START, expiresAt: expiry.kind === "never" ? null : START + 7 * 86_400_000 })]);
});

test("a full renewal refund reverses only its recurring credit, retaining the original once grant", async () => {
  const fixture = await context({ kind: "never" });
  await processPaymentFact({ fact: fixture.original, runtime: createTestBillingRuntime(fixture.runtime) });
  fixture.runtime.now = NEXT;
  await processPaymentFact({ fact: fixture.renewal, runtime: createTestBillingRuntime(fixture.runtime) });
  const reversed = await processPaymentFact({ fact: refund(fixture.renewal), runtime: createTestBillingRuntime(fixture.runtime) });
  expect(reversed.status).toBe("reversed");
  expect(reversed.fulfillments.map((item) => item.effect.effect.id)).toEqual(["recurring"]);
  const grants = (await fixture.ledger.listGrants({ target: fixture.target })).items;
  expect(grants.find((item) => item.effectId === "once")).toMatchObject({ revokedAt: null, startsAt: START, amount: 10 });
  expect(grants.find((item) => item.effectId === "recurring" && item.startsAt === NEXT)?.revokedAt).toBe(NEXT);
});

test("original refund, retry and both paid replays never resurrect the original once credit", async () => {
  const fixture = await context({ kind: "after_days", days: 7 });
  const issued = await processPaymentFact({ fact: fixture.original, runtime: createTestBillingRuntime(fixture.runtime) });
  const once = issued.fulfillments.find((item) => item.effect.effect.id === "once")!;
  const reversed = await processPaymentFact({ fact: refund(fixture.original), runtime: createTestBillingRuntime(fixture.runtime) });
  expect(reversed.fulfillments.find((item) => item.id === once.id)?.status).toBe("canceled");
  fixture.runtime.now = NEXT;
  await processPaymentFact({ fact: fixture.renewal, runtime: createTestBillingRuntime(fixture.runtime) });
  await processPaymentFact({ fact: fixture.original, runtime: createTestBillingRuntime(fixture.runtime) });
  await processPaymentFact({ fact: fixture.renewal, runtime: createTestBillingRuntime(fixture.runtime) });
  expect((await retryFulfillment({ workspaceId: fixture.target.workspaceId, fulfillmentId: once.id,
    actorId: "recovery", reason: "once-replay", requestKey: "once-replay", runtime: createTestBillingRuntime(fixture.runtime) })).status).toBe("canceled");
  await ensureDueGrants({ target: fixture.target, runtime: createTestBillingRuntime(fixture.runtime) });
  const grants = (await fixture.ledger.listGrants({ target: fixture.target })).items.filter((item) => item.effectId === "once");
  expect(grants).toEqual([expect.objectContaining({ grantId: once.grantId, startsAt: START, expiresAt: START + 7 * 86_400_000, revokedAt: START })]);
  expect((await fixture.ledger.listBuckets({ target: fixture.target })).items.find((item) => item.grantId === once.grantId))
    .toMatchObject({ available: 0, reversed: 10, revoked: true });
});

test("original reversal delivered before paid proof closes the original occurrence without granting it later", async () => {
  const fixture = await context({ kind: "never" });
  await processPaymentFact({ fact: refund(fixture.original), runtime: createTestBillingRuntime(fixture.runtime) });
  fixture.runtime.now = NEXT;
  await processPaymentFact({ fact: fixture.renewal, runtime: createTestBillingRuntime(fixture.runtime) });
  await processPaymentFact({ fact: fixture.original, runtime: createTestBillingRuntime(fixture.runtime) });
  await processPaymentFact({ fact: fixture.original, runtime: createTestBillingRuntime(fixture.runtime) });
  expect((await fixture.ledger.listGrants({ target: fixture.target })).items.filter((item) => item.effectId === "once")).toEqual([]);
  const records = await createTestBillingContext(createTestBillingRuntime(fixture.runtime)).db.select().from(billingFulfillmentTable);
  expect(records.filter((item) => item.effectId === "once")).toEqual([expect.objectContaining({ status: "canceled" })]);
});

test("changed original once terms still hit the exact immutable effect snapshot guard", async () => {
  const fixture = await context({ kind: "never" });
  const original = await processPaymentFact({ fact: fixture.original, runtime: createTestBillingRuntime(fixture.runtime) });
  const effect = original.fulfillments.find((item) => item.effect.effect.id === "once")!.effect;
  await expect(ensureEffect({ effect: { ...effect, periodEnd: NEXT - 1 }, runtime: createTestBillingRuntime(fixture.runtime) }))
    .rejects.toThrow("effect_conflict");
  expect((await fixture.ledger.listGrants({ target: fixture.target })).items.filter((item) => item.effectId === "once")).toHaveLength(1);
});

test("new paid intake appends its exact immutable event and repeated original facts cannot grow the accepted stream", async () => {
  const fixture = await context({ kind: "never" });
  await processPaymentFact({ fact: fixture.original, runtime: createTestBillingRuntime(fixture.runtime) });
  fixture.runtime.now = NEXT;
  await processPaymentFact({ fact: fixture.renewal, runtime: createTestBillingRuntime(fixture.runtime) });
  const db = createTestBillingContext(createTestBillingRuntime(fixture.runtime)).db;
  const before = await db.select().from(billingEventTable).orderBy(billingEventTable.sequence);
  const third: PaymentFact = { ...fixture.renewal, eventId: "evt_third", objectId: "il_third", invoiceId: "in_third",
    coverageKey: "third", coverageStart: END, coverageEnd: Date.UTC(2026, 3, 30), occurredAt: START + 1000 };
  fixture.runtime.now = END;
  await processPaymentFact({ fact: third, runtime: createTestBillingRuntime(fixture.runtime) });
  const accepted = await db.select().from(billingEventTable).orderBy(billingEventTable.sequence);
  expect(accepted.filter((event) => before.some((original) => original.eventId === event.eventId))).toEqual(before);
  const identity = `payment:${canonical([third.provider, third.accountId, third.mode, third.eventId, third.objectId])}`;
  const event = accepted.find((row) => row.eventId === identity)!;
  const facts = await db.select().from(billingPaymentFactTable);
  expect(facts.filter((row) => row.eventId === third.eventId && row.objectId === third.objectId)).toHaveLength(1);
  const fact = facts.find((row) => row.eventId === third.eventId)!;
  expect(event).toEqual({ sequence: event.sequence, eventId: identity, schemaVersion: 1, ...targetFields(fixture.target),
    requestKey: `payment:${third.eventId}:${third.objectId}`, type: "payment.paid", operationId: null, grantId: null,
    actorKind: "provider", actorId: third.accountId, reason: "paid", correlationId: fact.purchaseId,
    sourceKey: null, sourceId: fact.purchaseId, packageId: null, packageRevision: null, meterId: null, meterRevision: null,
    fulfillmentId: null, change: { kind: "payment", action: "paid", productRef: PRODUCT, coverageStart: third.coverageStart, coverageEnd: third.coverageEnd },
    occurredAt: third.occurredAt, createdAt: fact.createdAt });
  expect(event.sequence).toBeGreaterThan(Math.max(...before.map((row) => row.sequence)));
  const financial = await Promise.all([
    db.select().from(billingSourceTable), db.select().from(billingFulfillmentTable), db.select().from(billingGrantTable),
    db.select().from(billingBucketTable), db.select().from(billingLedgerTable),
  ]);
  fixture.runtime.now = END + 1000;
  for (const repeated of [third, fixture.original, fixture.renewal, third]) {
    await processPaymentFact({ fact: repeated, runtime: createTestBillingRuntime(fixture.runtime) });
  }
  expect(await db.select().from(billingEventTable).orderBy(billingEventTable.sequence)).toEqual(accepted);
  expect(await Promise.all([
    db.select().from(billingSourceTable), db.select().from(billingFulfillmentTable), db.select().from(billingGrantTable),
    db.select().from(billingBucketTable), db.select().from(billingLedgerTable),
  ])).toEqual(financial);
});

test("repeating a completed third paid intake advances only its processedAt while facts, events and assets remain unchanged", async () => {
  const fixture = await context({ kind: "never" });
  await processPaymentFact({ fact: fixture.original, runtime: createTestBillingRuntime(fixture.runtime) });
  fixture.runtime.now = NEXT;
  await processPaymentFact({ fact: fixture.renewal, runtime: createTestBillingRuntime(fixture.runtime) });
  const third: PaymentFact = { ...fixture.renewal, eventId: "evt_third_progress", objectId: "il_third_progress", invoiceId: "in_third_progress",
    coverageKey: "third-progress", coverageStart: END, coverageEnd: Date.UTC(2026, 3, 30), occurredAt: START + 1000 };
  fixture.runtime.now = END;
  await processPaymentFact({ fact: third, runtime: createTestBillingRuntime(fixture.runtime) });
  const db = createTestBillingContext(createTestBillingRuntime(fixture.runtime)).db;
  const facts = await db.select().from(billingPaymentFactTable).orderBy(billingPaymentFactTable.id);
  const original = facts.find((row) => row.eventId === third.eventId)!;
  expect(original).toMatchObject({ fact: third, createdAt: END, processedAt: END, nextAttemptAt: null });
  const events = await db.select().from(billingEventTable).orderBy(billingEventTable.sequence);
  const financial = await Promise.all([
    db.select().from(billingBalanceTable), db.select().from(billingSourceTable), db.select().from(billingFulfillmentTable),
    db.select().from(billingGrantTable), db.select().from(billingBucketTable), db.select().from(billingLedgerTable),
  ]);
  for (const now of [END + 1000, END + 2000, END + 3000]) {
    fixture.runtime.now = now;
    expect((await processPaymentFact({ fact: third, runtime: createTestBillingRuntime(fixture.runtime) })).status).toBe("fulfilled");
    expect(await db.select().from(billingPaymentFactTable).orderBy(billingPaymentFactTable.id))
      .toEqual(facts.map((row) => row.id === original.id ? { ...row, processedAt: now } : row));
    expect(await db.select().from(billingEventTable).orderBy(billingEventTable.sequence)).toEqual(events);
    expect(await Promise.all([
      db.select().from(billingBalanceTable), db.select().from(billingSourceTable), db.select().from(billingFulfillmentTable),
      db.select().from(billingGrantTable), db.select().from(billingBucketTable), db.select().from(billingLedgerTable),
    ])).toEqual(financial);
  }
  fixture.runtime.now = END + 4000;
  await expect(processPaymentFact({ fact: { ...third, occurredAt: third.occurredAt + 1 }, runtime: createTestBillingRuntime(fixture.runtime) }))
    .rejects.toThrow("payment_fact_conflict");
  expect(await db.select().from(billingPaymentFactTable).orderBy(billingPaymentFactTable.id))
    .toEqual(facts.map((row) => row.id === original.id ? { ...row, processedAt: END + 3000 } : row));
  expect(await db.select().from(billingEventTable).orderBy(billingEventTable.sequence)).toEqual(events);
  expect(await Promise.all([
    db.select().from(billingBalanceTable), db.select().from(billingSourceTable), db.select().from(billingFulfillmentTable),
    db.select().from(billingGrantTable), db.select().from(billingBucketTable), db.select().from(billingLedgerTable),
  ])).toEqual(financial);
});

async function context(expiry: OnceExpiry) {
  const tables = [billingBalanceTable, billingBucketTable, billingCommerceRequestTable,
    billingEventTable, billingFulfillmentAttemptTable, billingFulfillmentTable, billingGrantTable,
    billingLedgerTable, billingPaymentFactTable, billingPurchaseTable, billingReceiptTable, billingSourceTable];
  const adapter = createSqliteD1({ tables: [] });
  adapters.push(adapter);
  // JSON-expression query indexes are outside this unit adapter; native columns and plain identity indexes remain real SQL.
  for (const table of tables) {
    const config = getTableConfig(table);
    adapter.sqlite.exec(`CREATE TABLE "${config.name}" (${config.columns.map((column) => `"${column.name}" ${column.getSQLType()}${column.primary ? " PRIMARY KEY" : ""}${column.notNull ? " NOT NULL" : ""}`).join(",")})`);
    for (const index of config.indexes) {
      if (index.config.columns.every((column) => "name" in column)) {
        adapter.sqlite.exec(`CREATE ${index.config.unique ? "UNIQUE" : ""} INDEX "${index.config.name}" ON "${config.name}" (${index.config.columns.map((column) => `"${"name" in column ? column.name : ""}"`).join(",")})`);
      }
    }
  }
  const registry = createCatalogRegistry({ schemaVersion: 1, entitlements: [],
    wallets: [{ ...WALLET, name: "Fixture credit", kind: "credit_wallet", scope: { kind: "workspace" },
      unit: { id: "credit", maximum: 1000 }, consumption: "earliest_expiry_first" }],
    packages: [{ ...PACKAGE, name: "Fixture package", kind: "package", effects: [
      { id: "once", kind: "credit_grant", wallet: WALLET, amount: 10, eligibility: "paid_coverage", schedule: { kind: "payment_once" }, expiry },
      { id: "recurring", kind: "credit_grant", wallet: WALLET, amount: 2, eligibility: "paid_coverage",
        schedule: { kind: "recurring", interval: "month", anchor: "subscription_start" }, expiry: { kind: "grant_period_end" } },
    ] }], products: [{ ...PRODUCT, name: "Fixture subscription", kind: "subscription", price: { amountMinor: 100, currency: "usd", interval: "month" },
      packages: [PACKAGE], meters: [], maximumQuantity: 1 }], meters: [], sales: [] });
  const target = { workspaceId: "once-recipient" };
  const runtime: CommerceRuntime = createTestBillingRuntime({ database: adapter.database, registry, now: START });
  const scope = { provider: "stripe", accountId: "acct_once", mode: "test" } as const;
  const binding = { ...scope, productRef: PRODUCT, productId: "prod_once", priceId: "price_once", verifiedPrice: registry.getProduct(PRODUCT).price };
  runtime.bindings = [binding];
  const db = createTestBillingContext(createTestBillingRuntime(runtime)).db;
  await db.insert(billingPurchaseTable).values({ ...targetFields(target), actorId: "buyer", reason: "fixture",
    requestKey: "checkout", requestPayload: "{}", productId: PRODUCT.id, productRevision: PRODUCT.revision,
    bindingSnapshot: binding, quantity: 1, provider: scope.provider, accountId: scope.accountId, providerMode: scope.mode, status: "pending",
    checkoutSessionId: "cs_original", customerId: "cus_once", subscriptionId: "sub_once", subscriptionItemId: "si_once", createdAt: START, updatedAt: START });
  const original: PaymentFact = { ...scope, eventId: "evt_original", objectId: "il_original", checkoutSessionId: "cs_original",
    customerId: "cus_once", subscriptionId: "sub_once", subscriptionItemId: "si_once", invoiceId: "in_original",
    productId: binding.productId, priceId: binding.priceId, coverageKey: "original", quantity: 1, status: "paid",
    coverageStart: START, coverageEnd: NEXT, anchor: START, occurredAt: START };
  const renewal: PaymentFact = { ...original, eventId: "evt_renewal", objectId: "il_renewal", invoiceId: "in_renewal",
    coverageKey: "renewal", coverageStart: NEXT, coverageEnd: END, occurredAt: NEXT };
  return { target, runtime, original, renewal, ledger: createTestBillingLedger({ database: adapter.database, now: () => runtime.now }) };
}

function refund(fact: PaymentFact): PaymentFact {
  return { ...fact, eventId: `refund:${fact.eventId}`, objectId: `refund:${fact.objectId}`, status: "refunded",
    reversal: { amountMinor: 100, totalMinor: 100, requiresReview: false } };
}

type OnceExpiry = Exclude<GrantExpiry, { kind: "grant_period_end" }>;
