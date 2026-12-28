import { createTestBillingLedger } from "@xsaas/app/tests/fixtures/billing-ledger.ts";
import { createBillingAccess } from "@xsaas/saas-server/composition/billing/access.ts";
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Model-derived Billing transitions and cross-period accounting on the actual D1 adapter. */
import { env } from "cloudflare:workers";
import { describe, expect, test } from "vitest";
import { drizzle } from "drizzle-orm/d1";
import { billingPaymentFactTable, billingPurchaseTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { targetFields, targetKey } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import type { BalanceCharge, BillingCommand, BillingLedger, OperationState, UsageOperation } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import type { BillingTarget, PricingStrategy } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/registry.ts";
import type { PaymentFact } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import { toBillingUsageRecord } from "@xsaas/saas-server/modules/billing/history/contracts.ts";
import { listOperationAllocations } from "@xsaas/saas-server/modules/billing/queries/allocations/service.ts";
import { listAdminOperations } from "@xsaas/saas-server/modules/billing/queries/operations/service.ts";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { createBillingAdapters } from "@xsaas/saas-server/modules/billing/access/adapters.ts";
import type { BillingUsageCollector } from "@xsaas/saas-server/modules/billing/access/contracts.ts";
import { createBillingUsage } from "@xsaas/saas-server/modules/billing/access/usage.ts";
import { sameRef } from "@xsaas/saas-server/modules/billing/commerce/bindings.ts";
import { getSummary } from "@xsaas/saas-server/modules/billing/entitlements/service.ts";
import { grantPackage } from "@xsaas/saas-server/modules/billing/fulfillment/service.ts";

const NOW = Date.UTC(2030, 0, 31, 12);
const DAY_MS = 86_400_000;
const WALLET = { id: "billing-state-credit", revision: 1 };
const METER = { id: "billing-state-meter", revision: 1 };
const PACKAGE = { id: "billing-state-package", revision: 1 };
const QUOTA = { id: "billing-state-quota", revision: 1 };
const FEATURE = { id: "billing-state-access", revision: 1 };
const LARGE_PACKAGE = { id: "billing-state-large", revision: 1 };
const ADD_PACKAGE = { id: "billing-state-add", revision: 1 };
const PRODUCT = { id: "billing-state-product", revision: 1 };
const OTHER_PRODUCT = { id: "billing-state-other-product", revision: 1 };
const ACTIONS = ["start", "unknown", "extend", "commit", "never_started", "certified_stop"] as const;
const TERMINAL = "terminal_operation";
const TRANSITIONS: { state: OperationState; outcomes: Outcome[] }[] = [
  { state: "reserved", outcomes: ["started", "reconciliation_required", "reserved", "committed", "released", "released"] },
  { state: "started", outcomes: ["invalid_transition", "reconciliation_required", "started", "committed", "invalid_transition", "released"] },
  { state: "reconciliation_required", outcomes: ["invalid_transition", "reconciliation_required", "reconciliation_required", "committed", "invalid_transition", "released"] },
  { state: "committed", outcomes: [TERMINAL, TERMINAL, TERMINAL, TERMINAL, TERMINAL, TERMINAL] },
  { state: "released", outcomes: [TERMINAL, TERMINAL, TERMINAL, TERMINAL, TERMINAL, TERMINAL] },
];
const registry = getCatalogRegistry();
const meteredPackage = findMeteredPackage();

describe("PB-BIL-01: command/state transition matrix on D1", () => {
  test.each(TRANSITIONS.flatMap(({ state, outcomes }) => ACTIONS.map((action, index) => ({ state, action, outcome: outcomes[index] }))))(
    "$state + $action -> $outcome",
    async ({ state, action, outcome }) => {
      const fixture = context();
      await issue({ fixture, key: "funding", amount: 10 });
      const operation = await prepareState({ fixture, state });
      const before = await fixture.ledger.listBuckets({ target: fixture.command.target });
      const command = { ...fixture.command, operationId: operation.operationId, requestKey: `matrix:${action}` };
      const result = await applyAction({ fixture, command, action });
      const persisted = await fixture.ledger.getOperation({ target: fixture.command.target, operationId: operation.operationId });
      if (outcome === "invalid_transition" || outcome === TERMINAL) {
        expect(result).toEqual({ ok: false, code: outcome });
        expect(persisted).toEqual(operation);
        expect(await fixture.ledger.listBuckets({ target: fixture.command.target })).toEqual(before);
      } else {
        expect(result).toMatchObject({ ok: true, value: { state: outcome, initiatingActor: fixture.command.actor } });
        expect(persisted).toEqual(value(result));
        const bucket = (await fixture.ledger.listBuckets({ target: fixture.command.target })).items[0];
        expect(bucket).toMatchObject(action === "commit" ? { available: 6, held: 0, consumed: 4 }
          : action === "never_started" || action === "certified_stop" ? { available: 10, held: 0, consumed: 0 }
            : action === "extend" ? { available: 2, held: 8, consumed: 0 } : { available: 4, held: 6, consumed: 0 });
      }
      const events = await fixture.ledger.listEvents({ target: fixture.command.target });
      expect(await applyAction({ fixture, command, action })).toEqual(result);
      expect(await fixture.ledger.listEvents({ target: fixture.command.target })).toEqual(events);
      expect(events.items.filter((event) => event.requestKey === command.requestKey)).toHaveLength(1);
      await assertAccounting(fixture);
    },
  );
});

test("PB-BIL-02: old admission/extension receipts replay after terminal recovery without changing the operation", async () => {
  const fixture = context();
  await issue({ fixture, key: "funding", amount: 10 });
  const reserve = reservation({ fixture, key: "reserve", amount: 6 });
  const admitted = await fixture.ledger.reserve(reserve);
  const operationId = value(admitted).operationId;
  const extension = { ...fixture.command, requestKey: "extend", operationId, upperBound: 8, charges: [credit(8)] };
  const extended = await fixture.ledger.extend(extension);
  const recovery = { ...fixture.command, actor: { kind: "system" as const, id: "durable-executor" }, operationId };
  value(await fixture.ledger.markStarted({ ...recovery, requestKey: "start", evidence: "durable-dispatch" }));
  value(await fixture.ledger.markUnknown({ ...recovery, requestKey: "unknown", evidence: "provider-result-missing" }));
  const settlement = { ...recovery, requestKey: "commit", actualUsage: 3, charges: [credit(3)], evidence: "confirmed-result" };
  const committed = await fixture.ledger.commit(settlement);
  const before = await fixture.ledger.listEvents({ target: fixture.command.target });
  expect(await fixture.ledger.reserve(reserve)).toEqual(admitted);
  expect(await fixture.ledger.extend(extension)).toEqual(extended);
  expect(await fixture.ledger.commit(settlement)).toEqual(committed);
  expect(await fixture.ledger.reserve({ ...reserve, upperBound: 7 })).toEqual({ ok: false, code: "request_conflict" });
  const timeline = (await fixture.ledger.listEvents({ target: fixture.command.target, operationId })).items.reverse();
  expect(timeline.map((event) => event.type)).toEqual(["usage.reserved", "usage.extended", "usage.started", "usage.reconciliation_required", "usage.committed"]);
  expect(timeline.at(-1)?.actor).toEqual(recovery.actor);
  const stored = await fixture.ledger.getOperation({ target: fixture.command.target, operationId });
  expect(stored).toEqual(value(committed));
  expect(stored?.initiatingActor).toEqual(fixture.command.actor);
  expect(await fixture.ledger.listEvents({ target: fixture.command.target })).toEqual(before);
  expect(toBillingUsageRecord(value(committed))).toMatchObject({ operationId, state: "committed", actualUsage: 3, settledCharges: [credit(3)] });
  for (const privateField of ["evidence", "requestKey", "correlationId", "initiatingActor"]) {
    expect(toBillingUsageRecord(value(committed))).not.toHaveProperty(privateField);
  }
  await assertAccounting(fixture);
});

test("PB-BIL-03: independent daily batches keep original expiry while old held credits settle at the exact boundary", async () => {
  const fixture = context();
  await issue({ fixture, key: "day-0", amount: 20, expiresAt: NOW + 2 * DAY_MS });
  fixture.setNow(NOW + DAY_MS);
  await issue({ fixture, key: "day-1", amount: 20, startsAt: NOW + DAY_MS, expiresAt: NOW + 3 * DAY_MS });
  const operation = value(await fixture.ledger.reserve(reservation({ fixture, key: "reserve", amount: 25 })));
  fixture.setNow(NOW + 2 * DAY_MS);
  expect((await fixture.ledger.getBalanceSummary({ target: fixture.command.target }))[0]).toMatchObject({ available: 15, held: 25, nextExpiry: NOW + 3 * DAY_MS });
  const committed = value(await fixture.ledger.commit({ ...fixture.command, requestKey: "commit", operationId: operation.operationId,
    actualUsage: 10, charges: [credit(10)], evidence: "completed-ten" }));
  const grants = (await fixture.ledger.listGrants({ target: fixture.command.target })).items;
  const buckets = (await fixture.ledger.listBuckets({ target: fixture.command.target })).items;
  const old = grants.find((grant) => grant.sourceKey === "day-0");
  const fresh = grants.find((grant) => grant.sourceKey === "day-1");
  expect(buckets.find((bucket) => bucket.grantId === old?.grantId)).toMatchObject({ available: 0, held: 0, consumed: 10, expired: 10, expiresAt: NOW + 2 * DAY_MS });
  expect(buckets.find((bucket) => bucket.grantId === fresh?.grantId)).toMatchObject({ available: 20, held: 0, consumed: 0, expired: 0, expiresAt: NOW + 3 * DAY_MS });
  expect(toBillingUsageRecord(committed).settledCharges).toEqual([credit(10)]);
  const runtime = { database: env.D1_DB, now: NOW + 2 * DAY_MS };
  const scope = { kind: "target" as const, target: fixture.command.target };
  const allocations = await listOperationAllocations({ input: { scope, operationId: operation.operationId }, runtime: createTestBillingRuntime(runtime) });
  expect(allocations.items).toHaveLength(2);
  expect(allocations.items.reduce((sum, row) => sum + row.amount, 0)).toBe(25);
  expect(allocations.items.reduce((sum, row) => sum + row.consumed, 0)).toBe(10);
  for (const row of allocations.items) {
    expect(row.bucket.grantId).toBe(row.grant.grantId);
    expect(row.grant.target).toEqual(fixture.command.target);
    expect(row.bucket).toEqual(buckets.find((bucket) => bucket.bucketId === row.bucketId));
    expect(row.grant).toEqual(grants.find((grant) => grant.grantId === row.grant.grantId));
  }
  const operations = await listAdminOperations({ input: { scope, operationId: operation.operationId }, runtime: createTestBillingRuntime(runtime) });
  expect(operations.items).toEqual([committed]);
  expect((await fixture.ledger.getBalanceSummary({ target: fixture.command.target }))[0]).toMatchObject({ available: 20, held: 0, consumed: 10, nextExpiry: NOW + 3 * DAY_MS });
  fixture.setNow(NOW + 3 * DAY_MS);
  expect((await fixture.ledger.getBalanceSummary({ target: fixture.command.target }))[0]).toMatchObject({ available: 0, held: 0, consumed: 10, nextExpiry: null });
  await assertAccounting(fixture);
});

test("PB-BIL-04: old quota holds cannot extend from a new period and settle only their original bucket", async () => {
  const fixture = context();
  const oldPeriod = { start: NOW, end: NOW + DAY_MS };
  const newPeriod = { start: NOW + DAY_MS, end: NOW + 2 * DAY_MS };
  await issue({ fixture, key: "quota-old", amount: 10, period: oldPeriod, expiresAt: oldPeriod.end });
  const oldCharge = quotaCharge({ amount: 8, period: oldPeriod });
  const operation = value(await fixture.ledger.reserve({ ...reservation({ fixture, key: "old-reserve", amount: 8 }), charges: [oldCharge] }));
  fixture.setNow(newPeriod.start);
  await issue({ fixture, key: "quota-new", amount: 10, period: newPeriod, startsAt: newPeriod.start, expiresAt: newPeriod.end });
  expect(await fixture.ledger.extend({ ...fixture.command, requestKey: "old-extend", operationId: operation.operationId,
    upperBound: 9, charges: [quotaCharge({ amount: 9, period: oldPeriod })] })).toEqual({ ok: false, code: "insufficient_balance" });
  expect(await fixture.ledger.getBalanceSummary({ target: fixture.command.target })).toEqual(expect.arrayContaining([
    expect.objectContaining({ period: oldPeriod, available: 0, held: 8 }),
    expect.objectContaining({ period: newPeriod, available: 10, held: 0 }),
  ]));
  value(await fixture.ledger.consume({ ...reservation({ fixture, key: "new-consume", amount: 4 }), charges: [quotaCharge({ amount: 4, period: newPeriod })] }));
  const committed = value(await fixture.ledger.commit({ ...fixture.command, requestKey: "old-commit", operationId: operation.operationId,
    actualUsage: 3, charges: [quotaCharge({ amount: 3, period: oldPeriod })], evidence: "old-execution-completed" }));
  expect(committed.settledCharges).toEqual([quotaCharge({ amount: 3, period: oldPeriod })]);
  const buckets = (await fixture.ledger.listBuckets({ target: fixture.command.target })).items;
  expect(buckets.find((bucket) => bucket.period?.start === oldPeriod.start)).toMatchObject({ available: 0, held: 0, consumed: 3, expired: 7 });
  expect(buckets.find((bucket) => bucket.period?.start === newPeriod.start)).toMatchObject({ available: 6, held: 0, consumed: 4, expired: 0 });
  expect(await fixture.ledger.getBalanceSummary({ target: fixture.command.target })).toEqual([
    expect.objectContaining({ period: newPeriod, available: 6, held: 0, consumed: 4 }),
  ]);
  await assertAccounting(fixture);
});

test("PB-BIL-05: identical manual source and request identities remain independent across workspace/resource targets", async () => {
  const root = context();
  const resource = context({ target: { ...root.command.target, resource: { kind: "project", id: "record" } } });
  const other = context();
  for (const fixture of [root, resource, other]) {
    await issue({ fixture, key: "same-source", amount: 5 });
  }
  const operation = value(await resource.ledger.reserve(reservation({ fixture: resource, key: "same-reserve", amount: 5 })));
  expect(await root.ledger.reserve(reservation({ fixture: root, key: "too-much", amount: 6 }))).toEqual({ ok: false, code: "insufficient_balance" });
  for (const fixture of [root, other]) {
    expect(await fixture.ledger.getOperation({ target: fixture.command.target, operationId: operation.operationId })).toBeNull();
    expect(await fixture.ledger.commit({ ...fixture.command, requestKey: "foreign-commit", operationId: operation.operationId,
      actualUsage: 1, charges: [credit(1)], evidence: "wrong-target" })).toEqual({ ok: false, code: "not_found" });
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.command.target }))[0]).toMatchObject({ available: 5, held: 0, consumed: 0 });
  }
  const grantIds: string[] = [];
  for (const fixture of [root, resource, other]) {
    const grant = (await fixture.ledger.listGrants({ target: fixture.command.target })).items[0];
    expect(grant).toMatchObject({ target: fixture.command.target, sourceKey: "same-source", sourceId: "same-source", sourceKind: "manual" });
    grantIds.push(grant.grantId);
    await assertAccounting(fixture);
  }
  expect(new Set(grantIds).size).toBe(3);
});

test("PB-BIL-06: a declined receipt stays declined after funding, while a new execution may reserve", async () => {
  const fixture = context();
  const input = reservation({ fixture, key: "declined", amount: 3 });
  expect(await fixture.ledger.reserve(input)).toEqual({ ok: false, code: "insufficient_balance" });
  await issue({ fixture, key: "later-funding", amount: 10 });
  expect(await fixture.ledger.reserve(input)).toEqual({ ok: false, code: "insufficient_balance" });
  expect(await fixture.ledger.lookupCommandResult({ kind: "reserve", input })).toEqual({ ok: false, code: "insufficient_balance" });
  expect((await fixture.ledger.listOperations({ target: fixture.command.target })).items).toEqual([]);
  expect((await fixture.ledger.listEvents({ target: fixture.command.target })).items.filter((event) => event.requestKey === input.requestKey)).toHaveLength(1);
  expect(value(await fixture.ledger.reserve({ ...input, requestKey: "new-authorized-execution" })).state).toBe("reserved");
  expect((await fixture.ledger.getBalanceSummary({ target: fixture.command.target }))[0]).toMatchObject({ available: 7, held: 3, consumed: 0 });
  await assertAccounting(fixture);
});

test("PB-BIL-07: concurrent consumers exhaust only the new quota period while the old hold survives", async () => {
  const fixture = context();
  const oldPeriod = { start: NOW, end: NOW + DAY_MS };
  const newPeriod = { start: oldPeriod.end, end: oldPeriod.end + DAY_MS };
  await issue({ fixture, key: "old-quota", amount: 10, period: oldPeriod, expiresAt: oldPeriod.end });
  const old = value(await fixture.ledger.reserve({ ...reservation({ fixture, key: "old-reserve", amount: 8 }),
    charges: [quotaCharge({ amount: 8, period: oldPeriod })] }));
  fixture.setNow(newPeriod.start);
  await issue({ fixture, key: "new-quota", amount: 3, period: newPeriod, startsAt: newPeriod.start, expiresAt: newPeriod.end });
  const results = await Promise.all(Array.from({ length: 6 }, (_, index) => {
    const ledger = createTestBillingLedger({ database: env.D1_DB, now: () => newPeriod.start });
    return ledger.consume({ ...reservation({ fixture, key: `concurrent:${index}`, amount: 1 }),
      correlationId: `new-period-execution:${index}`, charges: [quotaCharge({ amount: 1, period: newPeriod })] });
  }));
  expect(results.filter((result) => result.ok)).toHaveLength(3);
  expect(results.filter((result) => !result.ok && result.code === "insufficient_balance")).toHaveLength(3);
  expect(await fixture.ledger.getOperation({ target: fixture.command.target, operationId: old.operationId })).toEqual(old);
  const balances = await fixture.ledger.getBalanceSummary({ target: fixture.command.target });
  expect(balances).toEqual(expect.arrayContaining([
    expect.objectContaining({ period: oldPeriod, available: 0, held: 8, consumed: 0 }),
    expect.objectContaining({ period: newPeriod, available: 0, held: 0, consumed: 3 }),
  ]));
  expect((await fixture.ledger.listOperations({ target: fixture.command.target })).items).toHaveLength(4);
  await assertAccounting(fixture);
});

test.skipIf(!meteredPackage)("PB-BIL-08: native usage prices published meter units against real aggregated grants and collected settlement", async () => {
  if (!meteredPackage) {
    return;
  }
  const { meter, packageDefinition, creditDebit, quotaDebit, creditEffect, quotaEffect } = meteredPackage;
  const fixture = context();
  const target = fixture.command.target;
  const runtime = { database: env.D1_DB, registry, now: NOW };
  const executionId = fixture.command.correlationId;
  const collectorCalls: { target: BillingTarget; executionId: string }[] = [];
  const adapters = createBillingAdapters({ resources: [], capacities: [], meters: [{ meter, collect: async (input) => {
    collectorCalls.push(input);
    return 2;
  } }] });
  const usage = createBillingUsage({ adapters, runtime: createTestBillingRuntime(runtime) , access: createBillingAccess({ adapters: adapters })});
  const input = { ...fixture.command, requestKey: "native-reserve", meter, businessOperation: "catalog-rated-execution", upperBound: 4 };
  expect(await usage.quote({ ...input, usage: -1 })).toEqual({ ok: false, code: "invalid_usage" });
  expect(await usage.quote({ ...input, usage: 4 })).toEqual({ ok: false, code: "feature_unavailable" });
  for (const requestKey of ["first-package", "second-package"]) {
    const granted = await grantPackage({ target, packageRef: packageDefinition, startsAt: NOW, expiresAt: NOW + 60_000,
      actorId: fixture.command.actor.id, reason: "isolated-native-catalog-grant", requestKey, runtime: createTestBillingRuntime(runtime) });
    expect(granted.fulfillments.every((fulfillment) => fulfillment.status === "succeeded")).toBe(true);
  }
  const summary = await getSummary({ target, runtime: createTestBillingRuntime(runtime) });
  for (const required of meter.requiredFeatures) {
    expect(summary.entitlements.find((entitlement) => entitlement.ref.id === required.id)).toMatchObject({ kind: "feature", amount: 1 });
  }
  const quotaEntitlement = summary.entitlements.find((entitlement) => entitlement.ref.id === quotaDebit.entitlement.id);
  expect(quotaEntitlement).toMatchObject({ kind: "period_quota", amount: quotaEffect.amount });
  expect(quotaEntitlement?.grantIds).toHaveLength(2);
  const balances = await fixture.ledger.getBalanceSummary({ target });
  const quotaBalance = balances.find((balance) => balance.kind === "period_quota" && balance.definition.id === quotaDebit.entitlement.id);
  expect(quotaBalance).toMatchObject({ available: quotaEffect.amount, held: 0, consumed: 0 });
  expect(quotaBalance?.period).toBeDefined();
  const wallet = registry.getWallet(creditDebit.wallet);
  const quotaDefinition = registry.getEntitlement(quotaDebit.entitlement);
  if (quotaDefinition.kind !== "period_quota" || !quotaBalance?.period) {
    throw new Error("native_usage_quota_fixture_missing");
  }
  const quotaPeriod = quotaBalance.period;
  const quotaUnit = quotaDefinition.unit.id;
  function expectedCharges(amount: number): BalanceCharge[] {
    return meter.debits.map((debit): BalanceCharge => debit.kind === "credit"
      ? { kind: "credit", definition: creditDebit.wallet, unit: wallet.unit.id, amount: creditDebit.strategy.amount * amount }
      : { kind: "period_quota", definition: quotaDebit.entitlement, unit: quotaUnit,
        amount: quotaDebit.strategy.amount * amount, period: quotaPeriod });
  }
  const quote = value(await usage.quote({ ...input, usage: 4 }));
  expect(quote.approvedCharges).toEqual(expectedCharges(4));
  expect(quote.meter).toEqual({ id: meter.id, revision: meter.revision });
  expect(quote.usageUnit).toBe(meter.usageUnit.id);
  const reserved = value(await usage.reserve(input));
  expect(reserved.charges).toEqual(expectedCharges(4));
  const command = { ...fixture.command, operationId: reserved.operationId };
  const extended = value(await usage.extend({ ...command, requestKey: "native-extend", upperBound: 6 }));
  expect(extended.charges).toEqual(expectedCharges(6));
  value(await usage.markStarted({ ...command, requestKey: "native-start", evidence: "durable-dispatch" }));
  const laterRuntime = { ...runtime, now: NOW + 120_000 };
  const later = createBillingUsage({ adapters, runtime: createTestBillingRuntime(laterRuntime) , access: createBillingAccess({ adapters: adapters })});
  expect((await getSummary({ target, runtime: createTestBillingRuntime(laterRuntime) })).entitlements.some((entitlement) => meter.requiredFeatures.some((required) => required.id === entitlement.ref.id))).toBe(false);
  expect(await later.quote({ ...input, usage: 1 })).toEqual({ ok: false, code: "feature_unavailable" });
  const committed = value(await later.commit({ ...command, actor: { kind: "system", id: "durable-native-executor" },
    requestKey: "native-commit", executionId, evidence: "confirmed-collector-result" }));
  expect(collectorCalls).toEqual([{ target, executionId }]);
  expect(committed).toMatchObject({ state: "committed", actualUsage: 2, initiatingActor: fixture.command.actor });
  expect(committed.settledCharges).toEqual(expectedCharges(2));
  const final = await fixture.ledger.getBalanceSummary({ target, now: laterRuntime.now });
  expect(final.find((balance) => balance.kind === "credit" && balance.definition.id === wallet.id)).toMatchObject({
    available: 2 * creditEffect.amount - 2 * creditDebit.strategy.amount, held: 0, consumed: 2 * creditDebit.strategy.amount,
  });
  expect(final.find((balance) => balance.kind === "period_quota" && balance.definition.id === quotaDefinition.id)).toMatchObject({
    available: 0, held: 0, consumed: 2 * quotaDebit.strategy.amount, period: quotaBalance.period,
  });
  await assertAccounting(fixture);
});

describe("PB-BIL-09: price strategy equivalence classes through native usage and collector", () => {
  test.each([
    { name: "flat zero", strategy: { kind: "flat" as const, amount: 7 }, admitted: 0, actual: 0, held: 0, settled: 0 },
    { name: "flat positive", strategy: { kind: "flat" as const, amount: 7 }, admitted: 6, actual: 2, held: 7, settled: 7 },
    { name: "block exact", strategy: { kind: "block" as const, amount: 5, size: 2 }, admitted: 4, actual: 2, held: 10, settled: 5 },
    { name: "block over boundary", strategy: { kind: "block" as const, amount: 5, size: 2 }, admitted: 5, actual: 3, held: 15, settled: 10 },
  ])("$name", async ({ strategy, admitted, actual, held, settled }) => {
    const scenario = nativeScenario({ strategy, collectedUsage: actual });
    await fundNativeScenario({ scenario, key: "base", expiresAt: NOW + 60_000 });
    const usage = scenario.usageAt(NOW);
    const input = { ...scenario.fixture.command, requestKey: "priced-reserve", meter: METER,
      businessOperation: "strategy-result", upperBound: admitted };
    const quote = value(await usage.quote({ ...input, usage: admitted }));
    expect(quote.approvedCharges.find((charge) => charge.kind === "credit")).toMatchObject({ amount: held, definition: WALLET, unit: "credit" });
    const reserved = value(await usage.reserve(input));
    expect(reserved.charges).toEqual(quote.approvedCharges);
    const balances = await scenario.fixture.ledger.getBalanceSummary({ target: input.target });
    expect(balances.find((balance) => balance.kind === "credit")).toMatchObject({ available: 100 - held, held, consumed: 0 });
    const command = { ...scenario.fixture.command, operationId: reserved.operationId };
    value(await usage.markStarted({ ...command, requestKey: "priced-start", evidence: "dispatched" }));
    const settlement = { ...command, requestKey: "priced-commit", executionId: input.correlationId, evidence: "measured-result" };
    const committed = value(await usage.commit(settlement));
    expect(committed).toMatchObject({ state: "committed", actualUsage: actual });
    expect(committed.settledCharges.find((charge) => charge.kind === "credit")).toMatchObject({ amount: settled });
    expect(committed.settledCharges.find((charge) => charge.kind === "period_quota")).toMatchObject({ amount: actual });
    expect(scenario.collectorCalls).toEqual([{ target: input.target, executionId: input.correlationId }]);
    const after = await scenario.fixture.ledger.getBalanceSummary({ target: input.target });
    expect(after.find((balance) => balance.kind === "credit")).toMatchObject({ available: 100 - settled, held: 0, consumed: settled });
    expect(after.find((balance) => balance.kind === "period_quota")).toMatchObject({ available: 10 - actual, held: 0, consumed: actual });
    expect(await usage.commit(settlement)).toEqual({ ok: true, value: committed });
    expect(await scenario.fixture.ledger.getBalanceSummary({ target: input.target })).toEqual(after);
    await assertAccounting(scenario.fixture);
  });
});

describe("PB-BIL-14: exact committed command recovery from durable receipts", () => {
  test.each(["unavailable collector", "changed collector", "removed collector and catalog"] as const)(
    "%s preserves the original result without another measurement or asset event",
    async (mode) => {
      let completed = false;
      const scenario = nativeScenario({ collect: async () => {
        if (completed && mode === "unavailable collector") {
          throw new Error("measurement_unavailable");
        }
        return completed ? 3 : 2;
      } });
      await fundNativeScenario({ scenario, key: "base", expiresAt: NOW + 60_000 });
      const { fixture } = scenario;
      const usage = scenario.usageAt(NOW);
      const reserved = value(await usage.reserve({ ...fixture.command, requestKey: "reserve", meter: METER,
        businessOperation: "durable-execution", upperBound: 4 }));
      const settlement = { ...fixture.command, actor: { kind: "system" as const, id: "durable-executor" },
        operationId: reserved.operationId, requestKey: "commit", executionId: fixture.command.correlationId, evidence: "immutable-result" };
      const committed = await usage.commit(settlement);
      expect(value(committed)).toMatchObject({ state: "committed", actualUsage: 2 });
      const before = await captureUsageState(fixture);
      completed = true;
      let recovery = scenario.usageAt(NOW + DAY_MS);
      if (mode === "removed collector and catalog") {
        const adapters = createBillingAdapters({ resources: [], capacities: [], meters: [] });
        recovery = createBillingUsage({ adapters, access: createBillingAccess({ adapters }),
          runtime: createTestBillingRuntime({ ...scenario.runtime, now: NOW + DAY_MS,
            registry: createCatalogRegistry({ schemaVersion: 1, entitlements: [], wallets: [], packages: [], meters: [], products: [], sales: [] }) }) });
      }
      expect(await recovery.commit(settlement)).toEqual(committed);
      expect(scenario.collectorCalls).toEqual([{ target: fixture.command.target, executionId: settlement.executionId }]);
      expect(await captureUsageState(fixture)).toEqual(before);
      await assertAccounting(fixture);
    },
  );

  test("receipt recovery fills only omitted measurements and keeps supplied Ledger parameters exact", async () => {
    const fixture = context();
    await issue({ fixture, key: "funding", amount: 10 });
    const reserved = value(await fixture.ledger.reserve(reservation({ fixture, key: "reserve", amount: 6 })));
    const command = { ...fixture.command, operationId: reserved.operationId, requestKey: "commit", evidence: "confirmed-result" };
    const settlement = { ...command, actualUsage: 3, charges: [credit(3)] };
    const committed = await fixture.ledger.commit(settlement);
    expect(value(committed)).toMatchObject({ state: "committed", actualUsage: 3 });
    const before = await captureUsageState(fixture);
    expect(await fixture.ledger.lookupCommandResult({ kind: "commit", input: command })).toEqual(committed);
    expect(await fixture.ledger.lookupCommandResult({ kind: "commit", input: settlement })).toEqual(committed);
    expect(await fixture.ledger.lookupCommandResult({ kind: "commit", input: { ...settlement, actualUsage: 4 } }))
      .toEqual({ ok: false, code: "request_conflict" });
    expect(await fixture.ledger.lookupCommandResult({ kind: "commit", input: { ...settlement, charges: [credit(4)] } }))
      .toEqual({ ok: false, code: "request_conflict" });
    expect(await captureUsageState(fixture)).toEqual(before);
  });

  test("changed caller parameters and execution identity cannot replay a committed receipt", async () => {
    let unavailable = false;
    const scenario = nativeScenario({ collect: async () => {
      if (unavailable) {
        throw new Error("measurement_unavailable");
      }
      return 2;
    } });
    await fundNativeScenario({ scenario, key: "base", expiresAt: NOW + 60_000 });
    const { fixture } = scenario;
    const usage = scenario.usageAt(NOW);
    const input = { ...fixture.command, requestKey: "reserve", meter: METER, businessOperation: "durable-execution", upperBound: 4 };
    const reserved = value(await usage.reserve(input));
    const settlement = { ...fixture.command, operationId: reserved.operationId, requestKey: "commit",
      executionId: input.correlationId, evidence: "immutable-result" };
    value(await usage.commit(settlement));
    const other = value(await usage.reserve({ ...input, requestKey: "other-reserve", correlationId: crypto.randomUUID() }));
    unavailable = true;
    const before = await captureUsageState(fixture);
    for (const changed of [
      { ...settlement, actor: { ...settlement.actor, id: "different-executor" } },
      { ...settlement, actor: { kind: "provider" as const, id: settlement.actor.id } },
      { ...settlement, reason: "different-reason" },
      { ...settlement, evidence: "different-evidence" },
      { ...settlement, operationId: other.operationId, correlationId: other.correlationId, executionId: other.correlationId },
      { ...settlement, requestKey: input.requestKey },
    ]) {
      expect(await usage.commit(changed)).toEqual({ ok: false, code: "request_conflict" });
    }
    expect(await usage.commit({ ...settlement, executionId: "different-execution" })).toEqual({ ok: false, code: "execution_mismatch" });
    expect(await usage.commit({ ...settlement, correlationId: "different-correlation" })).toEqual({ ok: false, code: "execution_mismatch" });
    expect(await usage.commit({ ...settlement, operationId: crypto.randomUUID() })).toEqual({ ok: false, code: "not_found" });
    expect(await usage.commit({ ...settlement, target: { workspaceId: crypto.randomUUID() } })).toEqual({ ok: false, code: "not_found" });
    expect(scenario.collectorCalls).toHaveLength(1);
    expect(await captureUsageState(fixture)).toEqual(before);
    await assertAccounting(fixture);
  });

  test("an uncommitted command still needs the collector and preserves its hold on dependency failure", async () => {
    let available = false;
    const scenario = nativeScenario({ collect: async () => {
      if (!available) {
        throw new Error("measurement_unavailable");
      }
      return 2;
    } });
    await fundNativeScenario({ scenario, key: "base", expiresAt: NOW + 60_000 });
    const { fixture } = scenario;
    const usage = scenario.usageAt(NOW);
    const reserved = value(await usage.reserve({ ...fixture.command, requestKey: "reserve", meter: METER,
      businessOperation: "durable-execution", upperBound: 4 }));
    const settlement = { ...fixture.command, operationId: reserved.operationId, requestKey: "commit",
      executionId: reserved.correlationId, evidence: "immutable-result" };
    const before = await captureUsageState(fixture);
    await expect(usage.commit(settlement)).rejects.toThrow("measurement_unavailable");
    expect(scenario.collectorCalls).toHaveLength(1);
    expect(await captureUsageState(fixture)).toEqual(before);
    expect((await fixture.ledger.listBuckets({ target: fixture.command.target })).items)
      .toEqual(expect.arrayContaining([expect.objectContaining({ kind: "credit", available: 96, held: 4, consumed: 0 })]));
    available = true;
    const committed = await usage.commit(settlement);
    expect(value(committed)).toMatchObject({ state: "committed", actualUsage: 2 });
    available = false;
    const after = await captureUsageState(fixture);
    expect(await usage.commit(settlement)).toEqual(committed);
    expect(scenario.collectorCalls).toHaveLength(2);
    expect(await captureUsageState(fixture)).toEqual(after);
    await assertAccounting(fixture);
  });

  test("a different key keeps its original terminal refusal instead of borrowing the current committed state", async () => {
    let unavailable = false;
    const scenario = nativeScenario({ collect: async () => {
      if (unavailable) {
        throw new Error("measurement_unavailable");
      }
      return 2;
    } });
    await fundNativeScenario({ scenario, key: "base", expiresAt: NOW + 60_000 });
    const { fixture } = scenario;
    const usage = scenario.usageAt(NOW);
    const reserved = value(await usage.reserve({ ...fixture.command, requestKey: "reserve", meter: METER,
      businessOperation: "durable-execution", upperBound: 4 }));
    const settlement = { ...fixture.command, operationId: reserved.operationId, requestKey: "commit",
      executionId: reserved.correlationId, evidence: "immutable-result" };
    value(await usage.commit(settlement));
    const other = { ...settlement, requestKey: "other-commit" };
    const refused = await usage.commit(other);
    expect(refused).toEqual({ ok: false, code: "terminal_operation" });
    unavailable = true;
    const before = await captureUsageState(fixture);
    expect(await usage.commit(other)).toEqual(refused);
    await expect(usage.commit({ ...settlement, requestKey: "never-submitted" })).rejects.toThrow("measurement_unavailable");
    expect(scenario.collectorCalls).toHaveLength(3);
    expect(await captureUsageState(fixture)).toEqual(before);
    await assertAccounting(fixture);
  });

  test("a released operation has no successful commit receipt", async () => {
    const scenario = nativeScenario({});
    await fundNativeScenario({ scenario, key: "base", expiresAt: NOW + 60_000 });
    const { fixture } = scenario;
    const usage = scenario.usageAt(NOW);
    const reserved = value(await usage.reserve({ ...fixture.command, requestKey: "reserve", meter: METER,
      businessOperation: "durable-execution", upperBound: 4 }));
    const command = { ...fixture.command, operationId: reserved.operationId };
    const released = value(await usage.release({ ...command, requestKey: "release",
      certification: { kind: "never_started", evidence: "not-dispatched" } }));
    const buckets = await fixture.ledger.listBuckets({ target: command.target });
    const entries = await fixture.ledger.listLedger({ target: command.target });
    const settlement = { ...command, executionId: reserved.correlationId, evidence: "immutable-result" };
    expect(await usage.commit({ ...settlement, requestKey: "release" })).toEqual({ ok: false, code: "request_conflict" });
    expect(scenario.collectorCalls).toHaveLength(0);
    expect(await usage.commit({ ...settlement, requestKey: "commit" })).toEqual({ ok: false, code: "terminal_operation" });
    expect(await fixture.ledger.getOperation({ target: command.target, operationId: reserved.operationId })).toEqual(released);
    expect(await fixture.ledger.listBuckets({ target: command.target })).toEqual(buckets);
    expect(await fixture.ledger.listLedger({ target: command.target })).toEqual(entries);
    await assertAccounting(fixture);
  });
});

test("PB-BIL-10: expiring base and additive quota packages never renew already consumed or held quota", async () => {
  const scenario = nativeScenario({});
  const { fixture } = scenario;
  const target = fixture.command.target;
  await fundNativeScenario({ scenario, key: "base", expiresAt: NOW + 3_600_000 });
  await fundNativeScenario({ scenario, key: "large", packageRef: LARGE_PACKAGE, startsAt: NOW + 60_000, expiresAt: NOW + 180_000 });
  await fundNativeScenario({ scenario, key: "add", packageRef: ADD_PACKAGE, startsAt: NOW + 120_000, expiresAt: NOW + 240_000 });
  const input = { ...fixture.command, meter: METER, businessOperation: "temporary-quota-packages" };
  value(await scenario.usageAt(NOW).consume({ ...input, requestKey: "initial-consume", upperBound: 1 }));
  const initial = await getSummary({ target, runtime: createTestBillingRuntime(scenario.runtime) });
  expect(initial.entitlements.find((item) => item.kind === "period_quota")?.amount).toBe(10);
  const expanded = scenario.usageAt(NOW + 60_000);
  const largeSummary = await getSummary({ target, runtime: createTestBillingRuntime({ ...scenario.runtime, now: NOW + 60_000 }) });
  expect(largeSummary.entitlements.find((item) => item.kind === "period_quota")?.amount).toBe(20);
  const held = value(await expanded.reserve({ ...input, requestKey: "held-on-large", upperBound: 8 }));
  const withAdd = scenario.usageAt(NOW + 120_000);
  const additiveSummary = await getSummary({ target, runtime: createTestBillingRuntime({ ...scenario.runtime, now: NOW + 120_000 }) });
  expect(additiveSummary.entitlements.find((item) => item.kind === "period_quota")?.amount).toBe(23);
  value(await withAdd.consume({ ...input, requestKey: "expanded-consume", upperBound: 10 }));
  expect((await fixture.ledger.getBalanceSummary({ target })).find((balance) => balance.kind === "period_quota")).toMatchObject({ available: 4, held: 8, consumed: 11 });
  for (const [now, cap] of [[NOW + 180_000, 13], [NOW + 240_000, 10]]) {
    const current = scenario.usageAt(now);
    const summary = await getSummary({ target, runtime: createTestBillingRuntime({ ...scenario.runtime, now }) });
    expect(summary.entitlements.find((item) => item.kind === "period_quota")?.amount).toBe(cap);
    expect((await fixture.ledger.getBalanceSummary({ target })).find((balance) => balance.kind === "period_quota")).toMatchObject({ available: 0, held: 8, consumed: 11 });
    expect(await current.consume({ ...input, requestKey: `after-expiry:${now}`, upperBound: 1 })).toEqual({ ok: false, code: "insufficient_balance" });
  }
  const committed = value(await scenario.usageAt(NOW + 240_000).commit({ ...fixture.command, requestKey: "old-hold-commit", operationId: held.operationId,
    executionId: input.correlationId, evidence: "old-dispatch-measured-two" }));
  expect(committed.actualUsage).toBe(2);
  expect(committed.settledCharges.find((charge) => charge.kind === "period_quota")?.amount).toBe(2);
  expect((await fixture.ledger.getBalanceSummary({ target })).find((balance) => balance.kind === "period_quota")).toMatchObject({ available: 0, held: 0, consumed: 13 });
  const grants = (await fixture.ledger.listGrants({ target })).items;
  const large = grants.find((grant) => grant.packageRef.id === LARGE_PACKAGE.id);
  expect((await fixture.ledger.listBuckets({ target })).items.find((bucket) => bucket.grantId === large?.grantId)).toMatchObject({ available: 0, held: 0, consumed: 12, expired: 8 });
  expect(scenario.collectorCalls).toEqual([{ target, executionId: input.correlationId }]);
  await assertAccounting(fixture);
});

describe("PB-BIL-11: active purchased meter authority does not guess a cheap or latest rate", () => {
  test.each([
    { name: "different active revisions", secondRevision: 2, foreign: false, ambiguous: true },
    { name: "same revision on two products", secondRevision: 1, foreign: false, ambiguous: false },
    { name: "other workspace product", secondRevision: 2, foreign: true, ambiguous: false },
  ])("$name", async ({ secondRevision, foreign, ambiguous }) => {
    const scenario = nativeScenario({ secondRevision, registeredRevision: 2, collectedUsage: 1 });
    await fundNativeScenario({ scenario, key: "base", expiresAt: NOW + DAY_MS });
    await seedNativeProduct({ scenario, productRef: PRODUCT, coverageEnd: NOW + 2_000 });
    await seedNativeProduct({ scenario, productRef: OTHER_PRODUCT, coverageEnd: NOW + 1_000,
      target: foreign ? { workspaceId: crypto.randomUUID() } : scenario.fixture.command.target });
    const input = { ...scenario.fixture.command, requestKey: "authority-reserve", meter: METER, businessOperation: "pinned-product-rate", upperBound: 1 };
    const current = scenario.usageAt(NOW);
    if (ambiguous) {
      expect(await current.reserve(input)).toEqual({ ok: false, code: "meter_ambiguous" });
      expect(await current.quote({ ...input, meter: { ...METER, revision: 2 }, usage: 1 })).toEqual({ ok: false, code: "meter_ambiguous" });
      expect((await scenario.fixture.ledger.listOperations({ target: input.target })).items).toEqual([]);
    } else {
      expect(value(await current.quote({ ...input, usage: 1 })).approvedCharges.find((charge) => charge.kind === "credit")?.amount).toBe(1);
    }
    const oneActive = scenario.usageAt(NOW + 1_000);
    const quote = value(await oneActive.quote({ ...input, usage: 1 }));
    expect(quote.approvedCharges.find((charge) => charge.kind === "credit")?.amount).toBe(1);
    expect(await oneActive.quote({ ...input, meter: { ...METER, revision: 2 }, usage: 1 })).toEqual({ ok: false, code: "meter_unavailable" });
    const operation = value(await oneActive.reserve({ ...input, requestKey: "after-conflict" }));
    const expired = scenario.usageAt(NOW + 2_000);
    const defaultQuote = value(await expired.quote({ ...input, meter: { ...METER, revision: 2 }, usage: 1 }));
    expect(defaultQuote.approvedCharges.find((charge) => charge.kind === "credit")?.amount).toBe(2);
    const settled = value(await expired.commit({ ...scenario.fixture.command, requestKey: "original-rate-commit", operationId: operation.operationId,
      executionId: input.correlationId, evidence: "original-product-execution" }));
    expect(settled.meter).toEqual(METER);
    expect(settled.settledCharges.find((charge) => charge.kind === "credit")?.amount).toBe(1);
    await assertAccounting(scenario.fixture);
  });
});

describe("PB-BIL-12: native quota refresh and old collector settlement at canonical calendar boundaries", () => {
  test.each([
    { name: "UTC day across US DST", period: { interval: "day" as const, anchor: "calendar_utc" as const },
      start: Date.UTC(2026, 2, 8), periodStart: Date.UTC(2026, 2, 8), boundary: Date.UTC(2026, 2, 9), end: Date.UTC(2026, 2, 10) },
    { name: "UTC month from Jan31 into leap February", period: { interval: "month" as const, anchor: "calendar_utc" as const },
      start: Date.UTC(2024, 0, 31, 12), periodStart: Date.UTC(2024, 0, 1), boundary: Date.UTC(2024, 1, 1), end: Date.UTC(2024, 2, 1) },
    { name: "Jan31 subscription month anniversary", period: { interval: "month" as const, anchor: "subscription_start" as const },
      start: Date.UTC(2024, 0, 31, 14, 15), periodStart: Date.UTC(2024, 0, 31, 14, 15), boundary: Date.UTC(2024, 1, 29, 14, 15), end: Date.UTC(2024, 2, 31, 14, 15) },
    { name: "leap-day yearly subscription anniversary", period: { interval: "year" as const, anchor: "subscription_start" as const },
      start: Date.UTC(2024, 1, 29, 8), periodStart: Date.UTC(2024, 1, 29, 8), boundary: Date.UTC(2025, 1, 28, 8), end: Date.UTC(2026, 1, 28, 8) },
  ])("$name", async ({ period, start, periodStart, boundary, end }) => {
    const scenario = nativeScenario({ period, now: start });
    const { fixture } = scenario;
    await fundNativeScenario({ scenario, key: "two-windows", startsAt: start, expiresAt: end });
    const input = { ...fixture.command, meter: METER, businessOperation: "calendar-refresh" };
    const initial = scenario.usageAt(start);
    value(await initial.consume({ ...input, requestKey: "old-consume", upperBound: 3 }));
    const reserveInput = { ...input, requestKey: "old-hold", upperBound: 4 };
    const held = await initial.reserve(reserveInput);
    const operation = value(held);
    const before = value(await scenario.usageAt(boundary - 1).quote({ ...input, usage: 1 }));
    expect(before.approvedCharges.find((charge) => charge.kind === "period_quota")?.period).toEqual({ start: periodStart, end: boundary });
    expect((await fixture.ledger.listGrants({ target: input.target })).items.filter((grant) => grant.kind === "period_quota")).toHaveLength(1);
    const refreshed = scenario.usageAt(boundary);
    const nextQuote = value(await refreshed.quote({ ...input, usage: 1 }));
    expect(nextQuote.approvedCharges.find((charge) => charge.kind === "period_quota")?.period).toEqual({ start: boundary, end });
    expect((await fixture.ledger.getBalanceSummary({ target: input.target })).filter((balance) => balance.kind === "period_quota")).toEqual(expect.arrayContaining([
      expect.objectContaining({ period: { start: periodStart, end: boundary }, available: 0, held: 4, consumed: 3 }),
      expect.objectContaining({ period: { start: boundary, end }, available: 10, held: 0, consumed: 0 }),
    ]));
    expect(await refreshed.reserve(reserveInput)).toEqual(held);
    value(await refreshed.consume({ ...input, requestKey: "new-consume", upperBound: 1 }));
    const committed = value(await refreshed.commit({ ...fixture.command, requestKey: "old-commit", operationId: operation.operationId,
      executionId: input.correlationId, evidence: "old-window-durable-result" }));
    expect(committed.settledCharges.find((charge) => charge.kind === "period_quota")).toMatchObject({ amount: 2, period: { start: periodStart, end: boundary } });
    expect((await fixture.ledger.getBalanceSummary({ target: input.target })).find((balance) => balance.kind === "period_quota")).toMatchObject({ period: { start: boundary, end }, available: 9, held: 0, consumed: 1 });
    const grants = (await fixture.ledger.listGrants({ target: input.target })).items.filter((grant) => grant.kind === "period_quota");
    expect(grants).toHaveLength(2);
    const expiredGrant = grants.find((grant) => grant.period?.end === boundary);
    expect((await fixture.ledger.listBuckets({ target: input.target })).items.find((bucket) => bucket.grantId === expiredGrant?.grantId)).toMatchObject({ available: 0, held: 0, consumed: 5, expired: 5 });
    expect(await scenario.usageAt(end).quote({ ...input, usage: 1 })).toEqual({ ok: false, code: "feature_unavailable" });
    expect((await getSummary({ target: input.target, runtime: createTestBillingRuntime({ ...scenario.runtime, now: end }) })).grants.filter((grant) => grant.kind === "period_quota").every((grant) => grant.status === "expired")).toBe(true);
    expect(scenario.collectorCalls).toEqual([{ target: input.target, executionId: input.correlationId }]);
    await assertAccounting(fixture);
  });
});

function nativeScenario({ strategy = { kind: "per_unit", amount: 1 }, period = { interval: "month", anchor: "calendar_utc" },
  now = NOW, collectedUsage = 2, secondRevision = 2, registeredRevision = 1, collect }: {
  strategy?: PricingStrategy; period?: { interval: "day" | "month" | "year"; anchor: "calendar_utc" | "subscription_start" };
  now?: number; collectedUsage?: number; secondRevision?: number; registeredRevision?: number;
  collect?: BillingUsageCollector["collect"];
}) {
  const fixture = context();
  const registry = createCatalogRegistry({ schemaVersion: 1,
    entitlements: [
      { ...FEATURE, name: "State scenario access", kind: "feature", scope: { kind: "workspace" }, combination: "union" },
      { ...QUOTA, name: "State scenario quota", kind: "period_quota", scope: { kind: "workspace" },
        unit: { id: "operation", maximum: 10_000 }, period, combination: "max_base_plus_sum" },
    ],
    wallets: [{ ...WALLET, name: "State scenario credits", kind: "credit_wallet", scope: { kind: "workspace" },
      unit: { id: "credit", maximum: 10_000 }, consumption: "earliest_expiry_first" }],
    packages: [
      { ...PACKAGE, name: "State scenario base", kind: "package", effects: [
        { id: "access", kind: "feature", entitlement: FEATURE, validity: "grant_window" },
        { id: "base", kind: "period_quota", entitlement: QUOTA, amount: 10, mode: "base", validity: "grant_window" },
        { id: "funding", kind: "credit_grant", wallet: WALLET, amount: 100,
          eligibility: "explicit_grant", schedule: { kind: "payment_once" }, expiry: { kind: "never" } },
      ] },
      { ...LARGE_PACKAGE, name: "State scenario larger base", kind: "package", effects: [
        { id: "base", kind: "period_quota", entitlement: QUOTA, amount: 20, mode: "base", validity: "grant_window" },
      ] },
      { ...ADD_PACKAGE, name: "State scenario addition", kind: "package", effects: [
        { id: "add", kind: "period_quota", entitlement: QUOTA, amount: 3, mode: "add", validity: "grant_window" },
      ] },
    ],
    meters: [1, 2].map((revision) => ({ ...METER, revision, name: "State scenario rate", kind: "meter", scope: { kind: "workspace" },
      usageUnit: { id: "operation", maximum: 64 }, requiredFeatures: [FEATURE], debits: [
        { kind: "credit", wallet: WALLET, strategy: revision === 1 ? strategy : { kind: "per_unit", amount: 2 } },
        { kind: "period_quota", entitlement: QUOTA, strategy: { kind: "per_unit", amount: 1 } },
      ] })),
    products: [
      { ...PRODUCT, name: "State scenario original product", kind: "subscription", price: { amountMinor: 100, currency: "usd", interval: "month" },
        packages: [PACKAGE], meters: [METER], maximumQuantity: 1 },
      { ...OTHER_PRODUCT, name: "State scenario second product", kind: "subscription", price: { amountMinor: 200, currency: "usd", interval: "month" },
        packages: [PACKAGE], meters: [{ ...METER, revision: secondRevision }], maximumQuantity: 1 },
    ], sales: [],
  });
  const runtime = { database: env.D1_DB, registry, now };
  const collectorCalls: { target: BillingTarget; executionId: string }[] = [];
  const adapters = createBillingAdapters({ resources: [], capacities: [], meters: [{ meter: { ...METER, revision: registeredRevision }, collect: async (input) => {
    collectorCalls.push(input);
    return collect ? collect(input) : collectedUsage;
  } }] });
  function usageAt(instant: number) {
    fixture.setNow(instant);
    return createBillingUsage({ adapters, runtime: createTestBillingRuntime({ ...runtime, now: instant }) , access: createBillingAccess({ adapters: adapters })});
  }
  fixture.setNow(now);
  return { fixture, runtime, collectorCalls, usageAt };
}

function fundNativeScenario({ scenario, key, packageRef = PACKAGE, startsAt = scenario.runtime.now, expiresAt }: {
  scenario: ReturnType<typeof nativeScenario>; key: string; packageRef?: { id: string; revision: number }; startsAt?: number; expiresAt: number;
}) {
  return grantPackage({ target: scenario.fixture.command.target, packageRef, startsAt, expiresAt,
    actorId: scenario.fixture.command.actor.id, reason: "isolated-native-billing-combination", requestKey: key, runtime: createTestBillingRuntime(scenario.runtime) });
}

async function seedNativeProduct({ scenario, productRef, coverageEnd, target = scenario.fixture.command.target }: {
  scenario: ReturnType<typeof nativeScenario>; productRef: { id: string; revision: number }; coverageEnd: number; target?: BillingTarget;
}) {
  const { now, registry } = scenario.runtime;
  const product = registry.getProduct(productRef);
  const db = drizzle(env.D1_DB);
  const [purchase] = await db.insert(billingPurchaseTable).values({ ...targetFields(target), actorId: scenario.fixture.command.actor.id,
    reason: "isolated-synthetic-product-authority", requestKey: crypto.randomUUID(), requestPayload: "{}",
    productId: product.id, productRevision: product.revision, quantity: 1, status: "paid",
    provider: "stripe", accountId: `fixture:${target.workspaceId}`, providerMode: "test", cancelAt: null,
    bindingSnapshot: { provider: "stripe", accountId: `fixture:${target.workspaceId}`, mode: "test", productRef,
      productId: `fixture:${product.id}`, priceId: `fixture-price:${product.id}`, verifiedPrice: product.price },
    createdAt: now, updatedAt: now }).returning();
  const fact: PaymentFact = { provider: "stripe", accountId: purchase.accountId, mode: "test", eventId: crypto.randomUUID(),
    objectId: crypto.randomUUID(), customerId: "isolated-synthetic-customer", productId: purchase.bindingSnapshot.productId,
    priceId: purchase.bindingSnapshot.priceId, coverageKey: crypto.randomUUID(), quantity: 1, status: "paid",
    coverageStart: now, coverageEnd, anchor: now, occurredAt: now };
  // These are processed local fixtures for the authority reader, not provider intake/recovery evidence.
  await db.insert(billingPaymentFactTable).values({ purchaseId: purchase.id, provider: fact.provider, accountId: fact.accountId,
    providerMode: fact.mode, eventId: fact.eventId, objectId: fact.objectId, coverageKey: fact.coverageKey,
    status: fact.status, coverageStart: fact.coverageStart, coverageEnd, anchor: now, occurredAt: now, fact,
    processedAt: now, nextAttemptAt: null, createdAt: now });
}

function findMeteredPackage() {
  // Optional published examples may be removed in a fork; never synthesize a sale or price to replace them.
  for (const meter of registry.document.meters) {
    const creditDebit = meter.debits.find((debit) => debit.kind === "credit");
    const quotaDebit = meter.debits.find((debit) => debit.kind === "period_quota");
    if (meter.scope.kind !== "workspace" || meter.requiredFeatures.length === 0 || meter.usageUnit.maximum < 6 || meter.debits.length !== 2
      || creditDebit?.kind !== "credit" || quotaDebit?.kind !== "period_quota"
      || creditDebit.strategy.kind !== "per_unit" || quotaDebit.strategy.kind !== "per_unit"
      || creditDebit.strategy.amount < 1 || quotaDebit.strategy.amount < 1) {
      continue;
    }
    for (const packageDefinition of registry.document.packages) {
      const creditEffect = packageDefinition.effects.find((effect) => effect.kind === "credit_grant" && sameRef({ first: effect.wallet, second: creditDebit.wallet }));
      const quotaEffect = packageDefinition.effects.find((effect) => effect.kind === "period_quota" && sameRef({ first: effect.entitlement, second: quotaDebit.entitlement }));
      const features = meter.requiredFeatures.every((required) => packageDefinition.effects.some((effect) => effect.kind === "feature" && sameRef({ first: effect.entitlement, second: required })));
      if (!features || packageDefinition.effects.length !== meter.requiredFeatures.length + 2
        || creditEffect?.kind !== "credit_grant" || quotaEffect?.kind !== "period_quota" || quotaEffect.mode !== "base"
        || creditEffect.expiry.kind !== "after_days" || creditEffect.amount < 6 * creditDebit.strategy.amount
        || quotaEffect.amount < 6 * quotaDebit.strategy.amount
        || 2 * creditEffect.amount > registry.getWallet(creditDebit.wallet).unit.maximum
        || !packageDefinition.effects.every((effect) => effect.kind === "credit_grant"
          ? effect.eligibility === "explicit_grant" && effect.schedule.kind === "payment_once" : effect.validity === "grant_window")) {
        continue;
      }
      return { meter, packageDefinition, creditDebit, quotaDebit, creditEffect, quotaEffect };
    }
  }
  return null;
}

function context({ target = { workspaceId: crypto.randomUUID() } }: { target?: BillingTarget } = {}): Fixture {
  let now = NOW;
  const command: BillingCommand = { target, actor: { kind: "user", id: "authorized-test-actor" },
    requestKey: "initial", reason: "isolated-billing-state-scenario", correlationId: crypto.randomUUID() };
  return { command, ledger: createTestBillingLedger({ database: env.D1_DB, now: () => now }), setNow: (next) => { now = next; } };
}

function credit(amount: number): BalanceCharge {
  return { kind: "credit", definition: WALLET, unit: "credit", amount };
}

function quotaCharge({ amount, period }: { amount: number; period: { start: number; end: number } }): BalanceCharge {
  return { kind: "period_quota", definition: QUOTA, unit: "operation", amount, period };
}

function reservation({ fixture, key, amount }: { fixture: Fixture; key: string; amount: number }) {
  return { ...fixture.command, requestKey: key, businessOperation: "trusted-state-scenario", meter: METER, upperBound: amount, charges: [credit(amount)] };
}

async function issue({ fixture, key, amount, startsAt = NOW, expiresAt = null, period }: {
  fixture: Fixture; key: string; amount: number; startsAt?: number; expiresAt?: number | null; period?: { start: number; end: number };
}) {
  return value(await fixture.ledger.grantSource({ ...fixture.command, requestKey: `grant:${key}`, sourceKey: key, sourceKind: "manual", sourceId: key,
    effects: [{ effectId: "funding", packageRef: PACKAGE, kind: period ? "period_quota" : "credit", definition: period ? QUOTA : WALLET,
      unit: period ? "operation" : "credit", amount, mode: "add", startsAt, expiresAt, ...(period ? { period } : {}) }] }));
}

async function prepareState({ fixture, state }: { fixture: Fixture; state: OperationState }): Promise<UsageOperation> {
  let operation = value(await fixture.ledger.reserve(reservation({ fixture, key: "reserve", amount: 6 })));
  const command = { ...fixture.command, operationId: operation.operationId };
  if (state === "started" || state === "reconciliation_required") {
    operation = value(await fixture.ledger.markStarted({ ...command, requestKey: "setup-start", evidence: "dispatch-record" }));
  }
  if (state === "reconciliation_required") {
    operation = value(await fixture.ledger.markUnknown({ ...command, requestKey: "setup-unknown", evidence: "result-unknown" }));
  }
  if (state === "committed") {
    operation = value(await fixture.ledger.commit({ ...command, requestKey: "setup-commit", actualUsage: 2, charges: [credit(2)], evidence: "used-two" }));
  }
  if (state === "released") {
    operation = value(await fixture.ledger.release({ ...command, requestKey: "setup-release", certification: { kind: "never_started", evidence: "dispatch-disabled" } }));
  }
  return operation;
}

function applyAction({ fixture, command, action }: { fixture: Fixture; command: BillingCommand & { operationId: string }; action: Action }) {
  switch (action) {
    case "start": return fixture.ledger.markStarted({ ...command, evidence: "durable-dispatch" });
    case "unknown": return fixture.ledger.markUnknown({ ...command, evidence: "result-unknown" });
    case "extend": return fixture.ledger.extend({ ...command, upperBound: 8, charges: [credit(8)] });
    case "commit": return fixture.ledger.commit({ ...command, actualUsage: 4, charges: [credit(4)], evidence: "used-four" });
    case "never_started": return fixture.ledger.release({ ...command, certification: { kind: "never_started", evidence: "not-dispatched" } });
    case "certified_stop": return fixture.ledger.release({ ...command, certification: { kind: "stopped_without_billable_usage", evidence: "verified-stop-no-charge" } });
  }
}

function value<T>(result: { ok: true; value: T } | { ok: false; code: string }): T {
  if (!result.ok) {
    throw new Error(`unexpected billing refusal: ${result.code}`);
  }
  return result.value;
}

async function assertAccounting(fixture: Fixture): Promise<void> {
  const target = fixture.command.target;
  const [buckets, grants, ledger, events] = await Promise.all([
    fixture.ledger.listBuckets({ target, limit: 200 }), fixture.ledger.listGrants({ target, limit: 200 }),
    fixture.ledger.listLedger({ target, limit: 200 }), fixture.ledger.listEvents({ target, limit: 200 }),
  ]);
  for (const page of [buckets, grants, ledger, events]) {
    expect(page.nextCursor).toBeNull();
  }
  for (const bucket of buckets.items) {
    const amounts = [bucket.available, bucket.held, bucket.consumed, bucket.expired, bucket.reversed];
    expect(amounts.every((amount) => Number.isSafeInteger(amount) && amount >= 0)).toBe(true);
    const grant = grants.items.find((item) => item.grantId === bucket.grantId);
    expect(grant).toBeDefined();
    expect(grant?.target).toEqual(target);
    expect(amounts.reduce((sum, amount) => sum + amount, 0)).toBe(grant?.amount);
    const entries = ledger.items.filter((entry) => entry.bucketId === bucket.bucketId);
    for (const [field, delta] of [["available", "availableDelta"], ["held", "heldDelta"], ["consumed", "consumedDelta"], ["expired", "expiredDelta"], ["reversed", "reversedDelta"]] as const) {
      expect(bucket[field]).toBe(entries.reduce((sum, entry) => sum + entry[delta], 0));
    }
  }
  for (const entry of ledger.items) {
    expect(buckets.items.some((bucket) => bucket.bucketId === entry.bucketId)).toBe(true);
    const event = events.items.find((item) => item.eventId === entry.eventId);
    expect(event?.target).toEqual(target);
    expect(event?.operationId).toBe(entry.operationId);
  }
  const stored = await env.D1_DB.prepare('SELECT COUNT(*) AS total FROM billing_operation WHERE "scopeKey" = ?').bind(targetKey(target)).first<{ total: number }>();
  expect((await fixture.ledger.listOperations({ target, limit: 200 })).items).toHaveLength(stored?.total ?? -1);
}

function captureUsageState(fixture: Fixture) {
  const target = fixture.command.target;
  return Promise.all([
    fixture.ledger.listOperations({ target, limit: 200 }),
    fixture.ledger.listBuckets({ target, limit: 200 }),
    fixture.ledger.listLedger({ target, limit: 200 }),
    fixture.ledger.listEvents({ target, limit: 200 }),
    env.D1_DB.prepare('SELECT "requestKey", command, result FROM billing_receipt WHERE "scopeKey" = ? ORDER BY "requestKey"')
      .bind(targetKey(target)).all<{ requestKey: string; command: string; result: string }>().then(({ results }) => results),
  ]);
}

interface Fixture { command: BillingCommand; ledger: BillingLedger; setNow: (now: number) => void }
type Action = typeof ACTIONS[number];
type Outcome = OperationState | "invalid_transition" | "terminal_operation";
