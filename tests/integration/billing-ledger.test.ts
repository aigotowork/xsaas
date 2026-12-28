import { createTestBillingLedger } from "@xsaas/app/tests/fixtures/billing-ledger.ts";
/** @aiPurpose Actual D1 proofs for atomic credits, quotas, replay, reconciliation and audit facts. */
import { env } from "cloudflare:workers";
import { describe, expect, test } from "vitest";
import { drizzle } from "drizzle-orm/d1";
import { billingPaymentFactTable, billingPurchaseTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { PaymentFact } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import { targetKey } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import type { BalanceCharge, BillingCommand, BillingLedger, GrantSourceInput, LedgerResult, ReserveInput, SourceGrantEffect } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { buildBillingEvent } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { createLedgerContext, eventIntent } from "@xsaas/saas-server/modules/billing/ledger/execution.ts";
import { createTestBillingLedgerRepo } from "@xsaas/app/tests/fixtures/billing-ledger.ts";
import { targetFields } from "@xsaas/saas-server/modules/billing/ledger/index.ts";

const WALLET = { id: "test-credit", revision: 1 };
const METER = { id: "test-operation", revision: 1 };
const PACKAGE = { id: "test-package", revision: 1 };
const NOW = Date.UTC(2026, 9, 1);

describe("billing ledger on real D1", () => {
  test("last balance concurrency allows only funded winners with matching operations and ledger", async () => {
    const fixture = context();
    await grant({ fixture, amount: 3 });
    const results = await Promise.all(Array.from({ length: 8 }, (_, index) => {
      const ledger = createTestBillingLedger({ database: env.D1_DB, now: () => NOW });
      return ledger.consume(reserveInput({ fixture, amount: 1, key: `spend-${index}` }));
    }));
    expect(results.filter((result) => result.ok)).toHaveLength(3);
    expect(results.filter((result) => !result.ok && result.code === "insufficient_balance")).toHaveLength(5);
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.command.target }))[0]).toMatchObject({ available: 0, held: 0, consumed: 3 });
    expect((await fixture.ledger.listOperations({ target: fixture.command.target })).items).toHaveLength(3);
    await assertLedgerAgreement(fixture);
  });

  test("identical racing requests replay one operation, changed scope parameters conflict", async () => {
    const fixture = context();
    await grant({ fixture, amount: 10 });
    const input = reserveInput({ fixture, amount: 3, key: "one" });
    const results = await Promise.all(Array.from({ length: 5 }, () => fixture.ledger.reserve(input)));
    const operationIds = results.map((result) => value(result).operationId);
    expect(new Set(operationIds).size).toBe(1);
    expect(await fixture.ledger.reserve({ ...input, upperBound: 4 })).toEqual({ ok: false, code: "request_conflict" });
    expect(await fixture.ledger.lookupCommandResult({ kind: "reserve", input })).toEqual(results[0]);
    expect(await fixture.ledger.lookupCommandResult({ kind: "consume", input })).toEqual({ ok: false, code: "request_conflict" });
    expect(await fixture.ledger.getOperation({ target: fixture.command.target, requestKey: "one" })).toMatchObject({ initiatingActor: fixture.command.actor, correlationId: fixture.command.correlationId });
    await assertLedgerAgreement(fixture);
  });

  test("source effect identity deduplicates across different request keys and rejects changed recipe", async () => {
    const fixture = context();
    const input = sourceInput({ fixture, amount: 11 });
    const results = await Promise.all(Array.from({ length: 5 }, (_, index) =>
      fixture.ledger.grantSource({ ...input, requestKey: `source-${index}` })));
    expect(new Set(results.map((result) => value(result).grants[0]?.grantId)).size).toBe(1);
    expect((await fixture.ledger.listBuckets({ target: fixture.command.target })).items).toHaveLength(1);
    expect(await fixture.ledger.grantSource({ ...input, requestKey: "changed", effects: [{ ...input.effects[0], amount: 12 }] })).toEqual({ ok: false, code: "source_conflict" });
    await assertLedgerAgreement(fixture);
  });

  test("all charge dimensions decline together without a partial credit debit", async () => {
    const fixture = context();
    await grant({ fixture, amount: 10 });
    const result = await fixture.ledger.reserve({ ...reserveInput({ fixture, amount: 3, key: "both" }), charges: [credit(3), { ...credit(1), definition: { id: "missing-wallet", revision: 1 } }] });
    expect(result).toEqual({ ok: false, code: "insufficient_balance" });
    expect((await fixture.ledger.listOperations({ target: fixture.command.target })).items).toHaveLength(0);
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.command.target }))[0]).toMatchObject({ available: 10, held: 0, consumed: 0 });
    await assertLedgerAgreement(fixture);
  });

  test("earliest expiry allocation and partial commit use held buckets after expiry", async () => {
    const fixture = context();
    await grant({ fixture, amount: 5, key: "later", expiresAt: NOW + 20_000 });
    await grant({ fixture, amount: 5, key: "earlier", expiresAt: NOW + 1_000 });
    const reserved = value(await fixture.ledger.reserve(reserveInput({ fixture, amount: 8, key: "reserve" })));
    const buckets = (await fixture.ledger.listBuckets({ target: fixture.command.target })).items;
    expect(buckets.find((bucket) => bucket.expiresAt === NOW + 1_000)).toMatchObject({ available: 0, held: 5 });
    expect(buckets.find((bucket) => bucket.expiresAt === NOW + 20_000)).toMatchObject({ available: 2, held: 3 });
    fixture.setNow(NOW + 2_000);
    expect(value(await fixture.ledger.commit({ ...fixture.command, requestKey: "commit", operationId: reserved.operationId, actualUsage: 6, charges: [credit(6)], evidence: "trusted-receipt" })).state).toBe("committed");
    const settled = (await fixture.ledger.listBuckets({ target: fixture.command.target })).items;
    expect(settled.find((bucket) => bucket.expiresAt === NOW + 1_000)).toMatchObject({ available: 0, held: 0, consumed: 5 });
    expect(settled.find((bucket) => bucket.expiresAt === NOW + 20_000)).toMatchObject({ available: 4, held: 0, consumed: 1 });
    await assertLedgerAgreement(fixture);
  });

  test("unknown execution retains expired hold and only certified stop releases to expiry", async () => {
    const fixture = context();
    await grant({ fixture, amount: 10, expiresAt: NOW + 1_000 });
    const operation = value(await fixture.ledger.reserve(reserveInput({ fixture, amount: 8, key: "reserve" })));
    value(await fixture.ledger.markStarted({ ...fixture.command, requestKey: "start", operationId: operation.operationId, evidence: "durable-job" }));
    value(await fixture.ledger.markUnknown({ ...fixture.command, requestKey: "unknown", operationId: operation.operationId, evidence: "provider-disconnected" }));
    fixture.setNow(NOW + 999_000);
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.command.target }))[0]).toMatchObject({ available: 0, held: 8 });
    expect(await fixture.ledger.release({ ...fixture.command, requestKey: "wrong-release", operationId: operation.operationId,
      certification: { kind: "never_started", evidence: "timeout-only" } })).toEqual({ ok: false, code: "invalid_transition" });
    value(await fixture.ledger.release({ ...fixture.command, requestKey: "certified-release", operationId: operation.operationId,
      certification: { kind: "stopped_without_billable_usage", evidence: "provider-certified-stopped-no-cost" } }));
    expect((await fixture.ledger.listBuckets({ target: fixture.command.target })).items[0]).toMatchObject({ available: 0, held: 0, consumed: 0, expired: 10 });
    await assertLedgerAgreement(fixture);
  });

  test("commit versus release has one terminal winner with no double refund or consumption", async () => {
    const fixture = context();
    await grant({ fixture, amount: 10 });
    const operation = value(await fixture.ledger.reserve(reserveInput({ fixture, amount: 10, key: "reserve" })));
    const results = await Promise.all([
      fixture.ledger.commit({ ...fixture.command, requestKey: "commit", operationId: operation.operationId, actualUsage: 7, charges: [credit(7)], evidence: "used-seven" }),
      fixture.ledger.release({ ...fixture.command, requestKey: "release", operationId: operation.operationId, certification: { kind: "never_started", evidence: "execution-disabled" } }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok && result.code === "terminal_operation")).toHaveLength(1);
    expect((await fixture.ledger.listBuckets({ target: fixture.command.target })).items[0]?.held).toBe(0);
    const final = await fixture.ledger.getOperation({ target: fixture.command.target, operationId: operation.operationId });
    expect(["committed", "released"]).toContain(final?.state);
    await assertLedgerAgreement(fixture);
  });

  test("failed extension and over-bound settlement preserve the original reservation", async () => {
    const fixture = context();
    await grant({ fixture, amount: 10 });
    const operation = value(await fixture.ledger.reserve(reserveInput({ fixture, amount: 8, key: "reserve" })));
    expect(await fixture.ledger.extend({ ...fixture.command, requestKey: "extend-failed", operationId: operation.operationId, upperBound: 11, charges: [credit(11)] })).toEqual({ ok: false, code: "insufficient_balance" });
    expect(await fixture.ledger.commit({ ...fixture.command, requestKey: "too-much", operationId: operation.operationId, actualUsage: 9, charges: [credit(9)], evidence: "invalid" })).toEqual({ ok: false, code: "upper_bound_exceeded" });
    expect(await fixture.ledger.getOperation({ target: fixture.command.target, operationId: operation.operationId })).toMatchObject({ upperBound: 8, state: "reserved" });
    const extended = value(await fixture.ledger.extend({ ...fixture.command, requestKey: "extend-ok", operationId: operation.operationId, upperBound: 10, charges: [credit(10)] }));
    expect(extended.upperBound).toBe(10);
    expect((await fixture.ledger.listBuckets({ target: fixture.command.target })).items[0]).toMatchObject({ available: 0, held: 10 });
    await assertLedgerAgreement(fixture);
  });

  test("revocation and negative adjustment cannot remove held funds", async () => {
    const fixture = context();
    const issued = value(await fixture.ledger.grantSource(sourceInput({ fixture, amount: 10 })));
    const operation = value(await fixture.ledger.reserve(reserveInput({ fixture, amount: 8, key: "reserve" })));
    expect(await fixture.ledger.adjustCredits({ ...fixture.command, requestKey: "negative-too-big", wallet: WALLET, unit: "credit", amount: -3, expiresAt: null })).toEqual({ ok: false, code: "insufficient_balance" });
    expect(value(await fixture.ledger.revokeGrant({ ...fixture.command, requestKey: "revoke", grantId: issued.grants[0].grantId }))).toMatchObject({ reversed: 2, held: 8 });
    value(await fixture.ledger.commit({ ...fixture.command, requestKey: "commit", operationId: operation.operationId, actualUsage: 3, charges: [credit(3)], evidence: "actual-three" }));
    expect((await fixture.ledger.listBuckets({ target: fixture.command.target })).items[0]).toMatchObject({ available: 0, held: 0, consumed: 3, reversed: 7, revoked: true });
    await assertLedgerAgreement(fixture);
  });

  test("period quota uses max base plus additions and never replenishes by grant replay", async () => {
    const fixture = context();
    const period = { start: NOW - 1_000, end: NOW + 10_000 };
    const quota = { id: "test-quota", revision: 1 };
    for (const [key, amount, mode] of [["base-a", 5, "base"], ["base-b", 7, "base"], ["add", 2, "add"]] as const) {
      const input = sourceInput({ fixture, amount, key });
      value(await fixture.ledger.grantSource({ ...input, effects: [{ ...input.effects[0], kind: "period_quota", definition: quota, unit: "request", mode, period }] }));
    }
    const charges: BalanceCharge[] = [{ kind: "period_quota", definition: quota, unit: "request", amount: 9, period }];
    value(await fixture.ledger.consume({ ...reserveInput({ fixture, amount: 9, key: "quota-spend" }), charges }));
    expect(await fixture.ledger.consume({ ...reserveInput({ fixture, amount: 1, key: "quota-exhausted" }), charges: [{ ...charges[0], amount: 1 }] })).toEqual({ ok: false, code: "insufficient_balance" });
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.command.target }))[0]).toMatchObject({ available: 0, consumed: 9 });
    await assertLedgerAgreement(fixture);
  });

  test("workspace/resource identity protects lookup, mutation and filter-bound cursors", async () => {
    const fixture = context();
    await grant({ fixture, amount: 10 });
    const operation = value(await fixture.ledger.reserve(reserveInput({ fixture, amount: 3, key: "reserve" })));
    const otherTarget = { ...fixture.command.target, resource: { kind: "project", id: "other" } };
    expect(await fixture.ledger.getOperation({ target: otherTarget, operationId: operation.operationId })).toBeNull();
    expect(await fixture.ledger.commit({ ...fixture.command, target: otherTarget, requestKey: "foreign-commit", operationId: operation.operationId, actualUsage: 1, charges: [credit(1)], evidence: "foreign" })).toEqual({ ok: false, code: "not_found" });
    const first = await fixture.ledger.listEvents({ target: fixture.command.target, limit: 1 });
    expect(first.nextCursor).not.toBeNull();
    await expect(fixture.ledger.listEvents({ target: otherTarget, limit: 1, cursor: first.nextCursor! })).rejects.toThrow("invalid_billing_cursor");
    await expect(fixture.ledger.listEvents({ target: fixture.command.target, type: "usage.reserved", limit: 1, cursor: first.nextCursor! })).rejects.toThrow("invalid_billing_cursor");
    const second = await fixture.ledger.listEvents({ target: fixture.command.target, limit: 1, cursor: first.nextCursor! });
    expect(second.items[0]?.eventId).not.toBe(first.items[0]?.eventId);
    expect(first.items[0]?.sequence).toBeGreaterThan(second.items[0]?.sequence ?? 0);
    expect(fixture.ledger.getBookmark()).not.toBeNull();
  });

  test("empty-charge feature operation retains normal idempotent lifecycle", async () => {
    const fixture = context();
    const operation = value(await fixture.ledger.reserve({ ...reserveInput({ fixture, amount: 0, key: "free" }), charges: [] }));
    expect(value(await fixture.ledger.commit({ ...fixture.command, requestKey: "free-commit", operationId: operation.operationId, actualUsage: 0, charges: [], evidence: "free-execution" })).state).toBe("committed");
    expect((await fixture.ledger.listOperations({ target: fixture.command.target })).items).toHaveLength(1);
  });

  test("admission reads only its balance and live funds despite unrelated retained history", async () => {
    const fixture = context();
    const source = sourceInput({ fixture, amount: 2, key: "historical" });
    const historical = Array.from({ length: 10 }, (_, index) => ({ ...source.effects[0], effectId: `old-${index}`,
      definition: index === 0 ? WALLET : { id: `old-unit-${index}`, revision: 1 }, startsAt: NOW - 100_000, expiresAt: NOW - 1 }));
    value(await fixture.ledger.grantSource({ ...source, effects: historical }));
    await grant({ fixture, amount: 5, key: "current" });
    const snapshot = await createTestBillingLedgerRepo(env.D1_DB).loadBalances({ target: fixture.command.target, now: NOW, charges: [credit(3)] });
    expect(snapshot.balances).toHaveLength(1);
    expect(snapshot.buckets).toHaveLength(1);
    expect(snapshot.grants).toHaveLength(0);
    value(await fixture.ledger.consume(reserveInput({ fixture, amount: 3, key: "spend-current" })));
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.command.target })).find((summary) => summary.definition.id === WALLET.id)).toMatchObject({ available: 2, consumed: 3 });
    await assertLedgerAgreement(fixture);
  });

  test("paid-source eligibility blocks refunds and restricts canceled catch-up to earned credits", async () => {
    const fixture = context();
    const purchase = await seedPurchase({ fixture, status: "refunded", cancelAt: NOW + 1_000 });
    const input = { ...sourceInput({ fixture, amount: 5, key: "paid-source" }), sourceKind: "purchase" as const, sourceId: purchase.id };
    expect(await fixture.ledger.grantSource(input)).toEqual({ ok: false, code: "invalid_transition" });
    await env.D1_DB.prepare('UPDATE billing_purchase SET status = \'canceled\' WHERE id = ?').bind(purchase.id).run();
    value(await fixture.ledger.grantSource({ ...input, sourceKey: "earned-credit", requestKey: "earned-credit" }));
    expect(await fixture.ledger.grantSource({ ...input, sourceKey: "noncredit", requestKey: "noncredit",
      effects: [{ ...input.effects[0], kind: "feature" }] })).toEqual({ ok: false, code: "invalid_transition" });
    expect(await fixture.ledger.grantSource({ ...input, sourceKey: "future-credit", requestKey: "future-credit",
      effects: [{ ...input.effects[0], startsAt: NOW + 2_000 }] })).toEqual({ ok: false, code: "invalid_transition" });
    expect((await fixture.ledger.listGrants({ target: fixture.command.target })).items).toHaveLength(1);
    await assertLedgerAgreement(fixture);
  });

  test.each(["refunded", "disputed"] as const)("%s facts forbid stale paid minting only in their coverage", async (status) => {
    const fixture = context();
    const purchase = await seedPurchase({ fixture });
    await seedReversal({ purchase, status, start: NOW - 1_000, end: NOW + 1_000 });
    const original = { ...sourceInput({ fixture, amount: 5, key: "reversed-original" }), sourceKind: "purchase" as const, sourceId: purchase.id };
    expect(await fixture.ledger.grantSource(original)).toEqual({ ok: false, code: "invalid_transition" });
    // A stale projector or a paid renewal can restore this projection; the immutable fact still gates issuance.
    await env.D1_DB.prepare('UPDATE billing_purchase SET status = \'paid\' WHERE id = ?').bind(purchase.id).run();
    expect(await fixture.ledger.grantSource({ ...original, requestKey: "stale-paid-retry" })).toEqual({ ok: false, code: "invalid_transition" });
    expect(await fixture.ledger.grantSource({ ...original, requestKey: "mixed-windows", sourceKey: "mixed-windows",
      effects: [{ ...original.effects[0], effectId: "earlier", startsAt: NOW - 2_000 }, original.effects[0]] })).toEqual({ ok: false, code: "invalid_transition" });
    const renewal = { ...original, requestKey: "renewal", sourceKey: "renewal",
      effects: [{ ...original.effects[0], startsAt: NOW + 1_000 }] };
    value(await fixture.ledger.grantSource(renewal));
    const otherPurchase = await seedPurchase({ fixture });
    value(await fixture.ledger.grantSource({ ...original, sourceId: otherPurchase.id, sourceKey: "other-purchase", requestKey: "other-purchase" }));
    await seedReversal({ purchase, status, start: NOW + 1_000, end: null });
    expect(await fixture.ledger.grantSource({ ...renewal, requestKey: "open-ended-reversal", sourceKey: "open-ended-reversal",
      effects: [{ ...renewal.effects[0], startsAt: NOW + 2_000 }] })).toEqual({ ok: false, code: "invalid_transition" });
    expect((await fixture.ledger.listGrants({ target: fixture.command.target })).items).toHaveLength(2);
    await assertLedgerAgreement(fixture);
  });

  test("a zero-row conditional write rolls back earlier bucket/event/ledger and later writes", async () => {
    const fixture = context();
    await grant({ fixture, amount: 10 });
    const bucket = (await fixture.ledger.listBuckets({ target: fixture.command.target })).items[0];
    const repo = createTestBillingLedgerRepo(env.D1_DB);
    const store = createLedgerContext({ repo, now: () => NOW });
    const snapshot = (await repo.readBalanceFacts({ target: fixture.command.target })).buckets.find((item) => item.bucketId === bucket.bucketId)!;
    const command = { ...fixture.command, requestKey: "forced-zero-row" };
    const eventId = crypto.randomUUID();
    await expect(store.execute({ method: "proof", input: command, plan: async () => ({ result: { ok: true, value: true }, writes: [
      eventIntent({ input: command, eventId, type: "credits.adjusted", now: NOW,
        change: { kind: "balance", action: "adjusted", definition: WALLET, unit: "credit", amount: -1 } }),
      { kind: "bucketChanged", input: command, bucket: snapshot, delta: { available: -1 } },
      { kind: "ledgerEntry", input: command, bucketId: bucket.bucketId, delta: { available: -1 }, eventId, now: NOW, operationId: null },
      { kind: "bucketChanged", input: command, bucket: { ...snapshot, bucketId: "missing-bucket" }, delta: { held: 1 } },
      eventIntent({ input: command, type: "credits.adjusted", now: NOW,
        change: { kind: "balance", action: "adjusted", definition: WALLET, unit: "credit", amount: 1 } }),
    ] }) })).rejects.toThrow("billing_contention");
    expect((await fixture.ledger.listBuckets({ target: fixture.command.target })).items[0]).toMatchObject({ available: 10, held: 0 });
    const receipt = await env.D1_DB.prepare('SELECT COUNT(*) AS count FROM billing_receipt WHERE "scopeKey" = ? AND "requestKey" = ?').bind(targetKey(command.target), command.requestKey).first<{ count: number }>();
    expect(receipt?.count).toBe(0);
    expect((await fixture.ledger.listEvents({ target: fixture.command.target })).items.some((event) => event.requestKey === command.requestKey)).toBe(false);
    await assertLedgerAgreement(fixture);
  });

  test("commerce event descriptor obeys a same-batch changed-row guard and deduplicates its identity", async () => {
    const fixture = context();
    await grant({ fixture, amount: 1 });
    const bucket = (await fixture.ledger.listBuckets({ target: fixture.command.target })).items[0];
    const eventId = crypto.randomUUID();
    const descriptor = buildBillingEvent({ input: { ...fixture.command, requestKey: "provider-event" },
      eventId, type: "payment.paid", now: NOW, occurredAt: NOW - 1_000, sourceId: "purchase", onlyWhenPreviousChanged: true,
      change: { kind: "payment", action: "paid", productRef: PACKAGE, coverageStart: NOW, coverageEnd: null } });
    await env.D1_DB.batch([
      env.D1_DB.prepare('UPDATE billing_bucket SET available = available WHERE "bucketId" = ?').bind("missing"),
      env.D1_DB.prepare(descriptor.query).bind(...(descriptor.values ?? [])),
    ]);
    expect((await fixture.ledger.listEvents({ target: fixture.command.target })).items.some((event) => event.eventId === eventId)).toBe(false);
    for (let attempt = 0; attempt < 2; attempt++) {
      await env.D1_DB.batch([
        env.D1_DB.prepare('UPDATE billing_bucket SET available = available WHERE "bucketId" = ?').bind(bucket.bucketId),
        env.D1_DB.prepare(descriptor.query).bind(...(descriptor.values ?? [])),
      ]);
    }
    const events = (await fixture.ledger.listEvents({ target: fixture.command.target })).items.filter((event) => event.eventId === eventId);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ schemaVersion: 1, occurredAt: NOW - 1_000, createdAt: NOW, sourceId: "purchase", change: { kind: "payment", action: "paid" } });
  });
});

function context() {
  let now = NOW;
  const command: BillingCommand = { target: { workspaceId: crypto.randomUUID() }, requestKey: "initial",
    actor: { kind: "user", id: "fixture-actor" }, reason: "integration-proof", correlationId: crypto.randomUUID() };
  return { command, ledger: createTestBillingLedger({ database: env.D1_DB, now: () => now }), setNow: (next: number) => { now = next; } };
}

function credit(amount: number): BalanceCharge {
  return { kind: "credit", definition: WALLET, unit: "credit", amount };
}

function reserveInput({ fixture, amount, key }: { fixture: Fixture; amount: number; key: string }): ReserveInput {
  return { ...fixture.command, requestKey: key, meter: METER, businessOperation: "trusted-test-operation", upperBound: amount, charges: [credit(amount)] };
}

function sourceInput({ fixture, amount, key = "grant", expiresAt = null }: {
  fixture: Fixture; amount: number; key?: string; expiresAt?: number | null;
}): GrantSourceInput {
  const effect: SourceGrantEffect = { effectId: "credits", packageRef: PACKAGE, kind: "credit", definition: WALLET,
    unit: "credit", amount, mode: "add", startsAt: NOW - 1, expiresAt };
  return { ...fixture.command, requestKey: key, sourceKey: key, sourceKind: "manual", sourceId: key, effects: [effect] };
}

async function seedPurchase({ fixture, status = "paid", cancelAt = null }: {
  fixture: Fixture; status?: "paid" | "refunded"; cancelAt?: number | null;
}) {
  const rows = await drizzle(env.D1_DB).insert(billingPurchaseTable).values({ ...targetFields(fixture.command.target),
    actorId: fixture.command.actor.id, reason: "payment-fixture", requestKey: crypto.randomUUID(), requestPayload: "{}",
    productId: PACKAGE.id, productRevision: PACKAGE.revision, bindingSnapshot: {
      provider: "stripe", accountId: "fixture-account", mode: "test", productRef: PACKAGE,
      productId: "provider-product", priceId: "provider-price", verifiedPrice: { amountMinor: 100, currency: "usd" },
    }, quantity: 1, provider: "stripe", accountId: "fixture-account", providerMode: "test", status,
    cancelAt, createdAt: NOW, updatedAt: NOW }).returning();
  return rows[0];
}

async function seedReversal({ purchase, status, start, end }: {
  purchase: typeof billingPurchaseTable.$inferSelect; status: "refunded" | "disputed"; start: number; end: number | null;
}) {
  const fact: PaymentFact = { provider: "stripe", accountId: purchase.accountId, mode: "test", eventId: crypto.randomUUID(),
    objectId: crypto.randomUUID(), customerId: "fixture-customer", productId: purchase.bindingSnapshot.productId,
    priceId: purchase.bindingSnapshot.priceId, coverageKey: crypto.randomUUID(), quantity: 1, status,
    coverageStart: start, coverageEnd: end, anchor: start, occurredAt: NOW };
  await drizzle(env.D1_DB).insert(billingPaymentFactTable).values({ purchaseId: purchase.id,
    provider: fact.provider, accountId: fact.accountId, providerMode: fact.mode, eventId: fact.eventId,
    objectId: fact.objectId, coverageKey: fact.coverageKey, status, coverageStart: start, coverageEnd: end,
    anchor: start, occurredAt: NOW, fact, processedAt: null, nextAttemptAt: null, createdAt: NOW });
}

async function grant(input: Parameters<typeof sourceInput>[0]) {
  return value(await input.fixture.ledger.grantSource(sourceInput(input)));
}

function value<T>(result: LedgerResult<T>): T {
  if (!result.ok) {
    throw new Error(`unexpected ledger failure: ${result.code}`);
  }
  return result.value;
}

async function assertLedgerAgreement(fixture: Fixture): Promise<void> {
  const buckets = (await fixture.ledger.listBuckets({ target: fixture.command.target, limit: 200 })).items;
  const ledger = (await fixture.ledger.listLedger({ target: fixture.command.target, limit: 200 })).items;
  const events = (await fixture.ledger.listEvents({ target: fixture.command.target, limit: 200 })).items;
  for (const bucket of buckets) {
    const entries = ledger.filter((entry) => entry.bucketId === bucket.bucketId);
    expect(bucket.available).toBe(entries.reduce((sum, entry) => sum + entry.availableDelta, 0));
    expect(bucket.held).toBe(entries.reduce((sum, entry) => sum + entry.heldDelta, 0));
    expect(bucket.consumed).toBe(entries.reduce((sum, entry) => sum + entry.consumedDelta, 0));
    expect(bucket.expired).toBe(entries.reduce((sum, entry) => sum + entry.expiredDelta, 0));
    expect(bucket.reversed).toBe(entries.reduce((sum, entry) => sum + entry.reversedDelta, 0));
    expect([bucket.available, bucket.held, bucket.consumed, bucket.expired, bucket.reversed].every((amount) => Number.isSafeInteger(amount) && amount >= 0)).toBe(true);
  }
  for (const entry of ledger) {
    expect(events.some((event) => event.eventId === entry.eventId)).toBe(true);
  }
  expect(events.every((event) => event.schemaVersion === 1 && event.actor.id && event.reason && event.correlationId)).toBe(true);
}

interface Fixture { command: BillingCommand; ledger: BillingLedger; setNow: (now: number) => void }
