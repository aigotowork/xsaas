import { createTestBillingLedger } from "@xsaas/app/tests/fixtures/billing-ledger.ts";
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Verify native source fences and fulfillment recovery transitions with real SQLite SQL; D1 acceptance is separate. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { billingBalanceTable, billingBucketTable, billingCommerceRequestTable, billingEventTable, billingFulfillmentAttemptTable, billingFulfillmentTable, billingGrantTable, billingLedgerTable, billingReceiptTable, billingSourceTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { createSqliteD1 } from "@xsaas/app/tests/fixtures/sqlite-d1.ts";
import { createCatalogRegistry } from "../catalog/registry";
import type { CommerceRuntime } from "../commerce/runtime";
import { PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey } from "../ledger/contracts";
import { targetKey } from "../ledger/index";
import { PROMOTION_SYSTEM_ACTOR_ID, type Fulfillment, type GrantFromSourceInput } from "./contracts";
import { ensureDueGrants, getFulfillment, grantFromSource, holdFromSource, revokeFromSource, retryFulfillment } from "./service";

vi.mock("server-only", () => ({}));

const NOW = Date.UTC(2026, 10, 1);
const STATES = ["scheduled", "pending", "processing", "retry_wait", "blocked", "succeeded", "canceled"] as const;
const WALLET = { id: "source-state-wallet", revision: 1 };
const PACKAGE = { id: "source-state-package", revision: 1 };
let adapter: ReturnType<typeof createSqliteD1>;
let runtime: CommerceRuntime;
let input: GrantFromSourceInput;

beforeEach(() => {
  adapter = createSqliteD1({ tables: [billingBalanceTable, billingBucketTable, billingCommerceRequestTable,
    billingEventTable, billingFulfillmentAttemptTable, billingFulfillmentTable, billingGrantTable,
    billingLedgerTable, billingReceiptTable, billingSourceTable] });
  adapter.sqlite.exec(`CREATE TABLE user (id TEXT PRIMARY KEY, emailVerified INTEGER, emailVerifiedAt INTEGER, bannedAt INTEGER);
    CREATE TABLE team (id TEXT PRIMARY KEY, personalOwnerId TEXT);
    INSERT INTO user VALUES ('recipient', 1, ${NOW}, NULL);
    INSERT INTO team VALUES ('personal', 'recipient');`);
  runtime = createTestBillingRuntime({ database: adapter.database, now: NOW, bindings: [], registry: createCatalogRegistry({
    schemaVersion: 1, entitlements: [], wallets: [{ ...WALLET, name: "Fixture credits", kind: "credit_wallet",
      scope: { kind: "workspace" }, unit: { id: "credit", maximum: 100 }, consumption: "earliest_expiry_first" }],
    packages: [{ ...PACKAGE, name: "Fixture reward", kind: "package", effects: [{ id: "credit", kind: "credit_grant",
      wallet: WALLET, amount: 2, eligibility: "explicit_grant", schedule: { kind: "payment_once" }, expiry: { kind: "after_days", days: 7 } }] }],
    products: [], meters: [], sales: [],
  }) });
  input = { source: { kind: "promotion", rewardId: "reward" }, target: { workspaceId: "personal" },
    packageRef: PACKAGE, quantity: 3, startsAt: NOW + 1_000, expiresAt: NOW + 1_000_000 };
});

afterEach(() => adapter.sqlite.close());

describe("source fulfillment recovery state matrix", () => {
  test.each([
    { state: "scheduled", delay: 0, selected: 1, outcome: "succeeded" },
    { state: "pending", delay: 0, selected: 1, outcome: "succeeded" },
    { state: "processing", delay: 0, selected: 1, outcome: "succeeded" },
    { state: "retry_wait", delay: 59_999, selected: 0, outcome: "retry_wait" },
    { state: "retry_wait", delay: 60_000, selected: 1, outcome: "succeeded" },
    { state: "blocked", delay: 0, selected: 0, outcome: "blocked" },
    { state: "succeeded", delay: 0, selected: 0, outcome: "succeeded" },
    { state: "canceled", delay: 0, selected: 0, outcome: "canceled" },
  ] as const)("$state at retry offset $delay selects $selected original effect", async ({ state, delay, selected, outcome }) => {
    const original = await prepareState(state);
    const attempts = adapter.sqlite.prepare("SELECT * FROM billing_fulfillment_attempt").all();
    runtime.now = input.startsAt + delay;
    expect(await ensureDueGrants({ target: input.target, runtime: createTestBillingRuntime(runtime) })).toBe(selected);
    const recovered = await getFulfillment({ workspaceId: input.target.workspaceId, fulfillmentId: original.id, runtime: createTestBillingRuntime(runtime) });
    expect(recovered).toMatchObject({ id: original.id, status: outcome, sourceId: input.source.rewardId, effect: original.effect });
    if (selected === 0) {
      expect(adapter.sqlite.prepare("SELECT * FROM billing_fulfillment_attempt").all()).toEqual(attempts);
    }
    if (outcome === "succeeded") {
      assertIssuedIdentity(recovered!);
    } else {
      expect(adapter.sqlite.prepare("SELECT * FROM billing_grant").all()).toEqual([]);
    }
    if (state === "blocked") {
      const resumed = (await grantFromSource({ ...input, runtime: createTestBillingRuntime(runtime) })).fulfillments[0];
      expect(resumed).toMatchObject({ id: original.id, status: "succeeded", effect: original.effect });
      assertIssuedIdentity(resumed);
    }
  });

  test("future effects create no attempt until the exact original due time", async () => {
    const original = (await grantFromSource({ ...input, runtime: createTestBillingRuntime(runtime) })).fulfillments[0];
    runtime.now = input.startsAt - 1;
    expect(await ensureDueGrants({ target: input.target, runtime: createTestBillingRuntime(runtime) })).toBe(0);
    expect(adapter.sqlite.prepare("SELECT * FROM billing_fulfillment_attempt").all()).toEqual([]);
    runtime.now = input.startsAt;
    expect(await ensureDueGrants({ target: input.target, runtime: createTestBillingRuntime(runtime) })).toBe(1);
    const issued = await getFulfillment({ workspaceId: input.target.workspaceId, fulfillmentId: original.id, runtime: createTestBillingRuntime(runtime) });
    expect(issued).toMatchObject({ id: original.id, status: "succeeded", effect: original.effect });
    assertIssuedIdentity(issued!);
  });

  test.each([-1, 0, 1])("late scheduler at original expiry offset %s never renews or duplicates the credit", async (offset) => {
    const original = (await grantFromSource({ ...input, runtime: createTestBillingRuntime(runtime) })).fulfillments[0];
    const expiresAt = original.effect.expiresAt!;
    runtime.now = expiresAt + offset;
    expect(await ensureDueGrants({ target: input.target, runtime: createTestBillingRuntime(runtime) })).toBe(1);
    const issued = (await getFulfillment({ workspaceId: input.target.workspaceId, fulfillmentId: original.id, runtime: createTestBillingRuntime(runtime) }))!;
    expect(issued).toMatchObject({ id: original.id, status: "succeeded", effect: original.effect });
    assertIssuedIdentity(issued);
    const ledger = createTestBillingLedger({ database: adapter.database, now: () => runtime.now });
    expect((await ledger.getBalanceSummary({ target: input.target }))[0])
      .toMatchObject({ available: offset < 0 ? 6 : 0, nextExpiry: offset < 0 ? expiresAt : null });
    const facts = assetFacts();
    runtime.now = expiresAt + 60_001;
    expect(await ensureDueGrants({ target: input.target, runtime: createTestBillingRuntime(runtime) })).toBe(0);
    expect((await grantFromSource({ ...input, runtime: createTestBillingRuntime(runtime) })).fulfillments[0])
      .toMatchObject({ id: original.id, grantId: issued.grantId, effect: original.effect });
    expect((await ledger.getBalanceSummary({ target: input.target }))[0].available).toBe(0);
    expect(assetFacts()).toEqual(facts);
  });

  test("recovery of a lost ledger link after expiry restores the original grant without minting again", async () => {
    const issued = await prepareState("succeeded");
    const facts = assetFacts();
    adapter.sqlite.prepare('UPDATE billing_fulfillment SET status = ?, "grantId" = NULL WHERE id = ?')
      .run("processing", issued.id);
    runtime.now = issued.effect.expiresAt! + 1;
    expect(await ensureDueGrants({ target: input.target, runtime: createTestBillingRuntime(runtime) })).toBe(1);
    expect(await getFulfillment({ workspaceId: input.target.workspaceId, fulfillmentId: issued.id, runtime: createTestBillingRuntime(runtime) }))
      .toMatchObject({ id: issued.id, status: "succeeded", grantId: issued.grantId, effect: issued.effect });
    const ledger = createTestBillingLedger({ database: adapter.database, now: () => runtime.now });
    expect((await ledger.getBalanceSummary({ target: input.target }))[0].available).toBe(0);
    const after = assetFacts();
    expect(after.sources).toEqual(facts.sources);
    expect(after.grants).toEqual(facts.grants);
    expect(after.buckets).toEqual(facts.buckets);
    expect(after.ledger).toEqual(facts.ledger);
  });
});

describe("permanent hold and revoke source fences", () => {
  test.each([false, true])("source hold persists across original expiry with issued=%s", async (issued) => {
    const original = await prepareState(issued ? "succeeded" : "scheduled");
    runtime.now = original.effect.expiresAt! - 1;
    await holdFromSource({ source: input.source, target: input.target, runtime: createTestBillingRuntime(runtime) });
    const facts = assetFacts();
    const ledger = createTestBillingLedger({ database: adapter.database, now: () => runtime.now });
    for (const offset of [-1, 0, 1]) {
      runtime.now = original.effect.expiresAt! + offset;
      expect(await ensureDueGrants({ target: input.target, runtime: createTestBillingRuntime(runtime) })).toBe(0);
      const retry = await retryFulfillment({ workspaceId: input.target.workspaceId, fulfillmentId: original.id,
        actorId: PROMOTION_SYSTEM_ACTOR_ID, reason: "held-expiry-retry", requestKey: `expiry:${offset}`, runtime: createTestBillingRuntime(runtime) });
      expect(retry).toMatchObject({ id: original.id, status: issued ? "succeeded" : "blocked",
        grantId: original.grantId, effect: original.effect });
      await expect(grantFromSource({ ...input, runtime: createTestBillingRuntime(runtime) })).rejects.toThrow("source_held");
      const balances = await ledger.getBalanceSummary({ target: input.target });
      expect(balances.reduce((sum, balance) => sum + balance.available, 0)).toBe(issued && offset < 0 ? 6 : 0);
    }
    const after = assetFacts();
    expect(after.sources).toEqual(facts.sources);
    expect(after.grants).toEqual(facts.grants);
    expect(after.buckets).toEqual(facts.buckets);
    expect(after.ledger).toEqual(facts.ledger);
    expect(adapter.sqlite.prepare('SELECT parameters FROM billing_commerce_request WHERE "scopeKey" = ? AND "requestKey" = ?')
      .get(PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey({ rewardId: input.source.rewardId, phase: "hold" })))
      .toEqual({ parameters: expect.any(String) });
  });

  test.each(STATES)("hold preserves issued/terminal facts and fences unissued %s", async (state) => {
    const original = await prepareState(state);
    const command = { source: input.source, target: input.target, runtime };
    const held = (await holdFromSource({ ...command, runtime: createTestBillingRuntime(command.runtime) })).fulfillments[0];
    const terminal = state === "succeeded" || state === "canceled";
    expect(held).toMatchObject({ id: original.id, status: terminal ? state : "blocked", effect: original.effect,
      ...(terminal ? {} : { code: "source_held" }) });
    const facts = assetFacts();
    expect((await holdFromSource({ ...command, runtime: createTestBillingRuntime(command.runtime) })).fulfillments).toEqual([held]);
    expect(assetFacts()).toEqual(facts);
    await expect(grantFromSource({ ...input, runtime: createTestBillingRuntime(runtime) })).rejects.toThrow(state === "canceled" ? "source_canceled" : "source_held");
    expect(await ensureDueGrants({ target: input.target, runtime: createTestBillingRuntime(runtime) })).toBe(0);
    const retry = await retryFulfillment({ workspaceId: input.target.workspaceId, fulfillmentId: original.id,
      actorId: PROMOTION_SYSTEM_ACTOR_ID, reason: "fixture_retry", requestKey: "explicit-after-hold", runtime: createTestBillingRuntime(runtime) });
    expect(retry.status).toBe(terminal ? state : "blocked");
    if (state === "succeeded") {
      assertIssuedIdentity(retry);
    } else {
      expect(adapter.sqlite.prepare("SELECT * FROM billing_grant").all()).toEqual([]);
    }
    const canceled = await revokeFromSource({ ...command, runtime: createTestBillingRuntime(command.runtime) });
    expect(canceled.fulfillments[0]).toMatchObject({ id: original.id, status: "canceled" });
    expect(canceled.revocations).toEqual(state === "succeeded"
      ? [{ grantId: original.grantId, reversed: 6, held: 0, consumed: 0, requiresReview: false }] : []);
    await expect(grantFromSource({ ...input, runtime: createTestBillingRuntime(runtime) })).rejects.toThrow("source_canceled");
  });

  test.each(STATES)("revoke closes %s permanently and replays its original grant receipt", async (state) => {
    const original = await prepareState(state);
    const command = { source: input.source, target: input.target, runtime };
    const canceled = await revokeFromSource({ ...command, runtime: createTestBillingRuntime(command.runtime) });
    expect(canceled.fulfillments[0]).toMatchObject({ id: original.id, status: "canceled", effect: original.effect });
    expect(canceled.revocations).toEqual(state === "succeeded"
      ? [{ grantId: original.grantId, reversed: 6, held: 0, consumed: 0, requiresReview: false }] : []);
    const facts = assetFacts();
    expect((await revokeFromSource({ ...command, runtime: createTestBillingRuntime(command.runtime) })).revocations).toEqual(canceled.revocations);
    expect(await ensureDueGrants({ target: input.target, runtime: createTestBillingRuntime(runtime) })).toBe(0);
    await expect(grantFromSource({ ...input, runtime: createTestBillingRuntime(runtime) })).rejects.toThrow("source_canceled");
    expect(assetFacts()).toEqual(facts);
    expect(adapter.sqlite.prepare('SELECT parameters FROM billing_commerce_request WHERE "scopeKey" = ? AND "requestKey" = ?')
      .get(PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey({ rewardId: input.source.rewardId, phase: "revoke" })))
      .toEqual({ parameters: expect.any(String) });
    const buckets = adapter.sqlite.prepare("SELECT * FROM billing_bucket").all();
    expect(buckets).toEqual(state === "succeeded"
      ? [expect.objectContaining({ grantId: original.grantId, available: 0, reversed: 6, revoked: 1, expiresAt: input.expiresAt })] : []);
  });
});

async function prepareState(state: Fulfillment["status"]): Promise<Fulfillment> {
  const planned = (await grantFromSource({ ...input, runtime: createTestBillingRuntime(runtime) })).fulfillments[0];
  runtime.now = input.startsAt;
  if (state === "succeeded") {
    return (await grantFromSource({ ...input, runtime: createTestBillingRuntime(runtime) })).fulfillments[0];
  }
  if (state === "canceled") {
    return (await revokeFromSource({ source: input.source, target: input.target, runtime: createTestBillingRuntime(runtime) })).fulfillments[0];
  }
  // Seed persisted worker interruption states; subsequent selection, funding and fences use native SQL.
  adapter.sqlite.prepare('UPDATE billing_fulfillment SET status = ?, "nextAttemptAt" = ? WHERE id = ?')
    .run(state, state === "retry_wait" ? input.startsAt + 60_000 : null, planned.id);
  return { ...planned, status: state };
}

function assertIssuedIdentity(fulfillment: Fulfillment) {
  const scopeKey = targetKey(input.target);
  const grants = adapter.sqlite.prepare("SELECT * FROM billing_grant").all();
  expect(grants).toEqual([expect.objectContaining({ grantId: fulfillment.grantId, scopeKey, workspaceId: input.target.workspaceId,
    sourceKind: "promotion", sourceId: input.source.rewardId, sourceKey: fulfillment.effect.key, effectId: "credit",
    packageId: PACKAGE.id, packageRevision: PACKAGE.revision, definitionId: WALLET.id, definitionRevision: WALLET.revision,
    unit: "credit", amount: 6, startsAt: input.startsAt, expiresAt: input.expiresAt, revokedAt: null })]);
  const source = adapter.sqlite.prepare("SELECT * FROM billing_source").get();
  expect(source).toMatchObject({ sourceRecordId: grants[0].sourceRecordId, scopeKey,
    sourceKind: "promotion", sourceId: input.source.rewardId, sourceKey: fulfillment.effect.key });
  const buckets = adapter.sqlite.prepare("SELECT * FROM billing_bucket").all();
  expect(buckets).toEqual([expect.objectContaining({ grantId: fulfillment.grantId, scopeKey, available: 6,
    held: 0, consumed: 0, expired: 0, reversed: 0, startsAt: input.startsAt, expiresAt: input.expiresAt })]);
  const events = adapter.sqlite.prepare("SELECT * FROM billing_event WHERE type = 'credits.granted'").all();
  expect(events).toEqual([expect.objectContaining({ grantId: fulfillment.grantId, fulfillmentId: fulfillment.id,
    scopeKey, sourceId: input.source.rewardId, sourceKey: fulfillment.effect.key,
    actorKind: "system", actorId: PROMOTION_SYSTEM_ACTOR_ID, correlationId: fulfillment.id,
    packageId: PACKAGE.id, packageRevision: PACKAGE.revision })]);
  expect(adapter.sqlite.prepare("SELECT * FROM billing_ledger").all()).toEqual([expect.objectContaining({
    scopeKey, eventId: events[0].eventId, bucketId: buckets[0].bucketId,
    availableDelta: 6, heldDelta: 0, consumedDelta: 0, expiredDelta: 0, reversedDelta: 0 })]);
}

function assetFacts() {
  return { sources: adapter.sqlite.prepare("SELECT * FROM billing_source").all(),
    grants: adapter.sqlite.prepare("SELECT * FROM billing_grant").all(),
    buckets: adapter.sqlite.prepare("SELECT * FROM billing_bucket").all(),
    ledger: adapter.sqlite.prepare("SELECT * FROM billing_ledger").all(),
    events: adapter.sqlite.prepare("SELECT * FROM billing_event").all() };
}
