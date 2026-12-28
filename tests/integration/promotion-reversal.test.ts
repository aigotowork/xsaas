import { createBillingLedgerRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
/** @aiPurpose Real D1 acceptance for cumulative promotion source reversals and guarded ledger agreement. */
import { env } from "cloudflare:workers";
import { createTestBillingContext, createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
import { describe, expect, test } from "vitest";
import { teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { createCatalogRegistry, type CatalogDocument } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { executeFulfillment, readSourceReceipt } from "@xsaas/saas-server/modules/billing/fulfillment/service.ts";
import { getFulfillment, grantFromSource, holdFromSource, revokeFromSource, ensureDueGrants, reverseFromSource, type GrantFromSourceInput } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import { PROMOTION_SYSTEM_ACTOR_ID } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import { createBillingLedger, targetKey, promotionSourceRequestKey, type LedgerResult } from "@xsaas/saas-server/modules/billing/ledger/index.ts";

const NOW = Date.UTC(2026, 9, 1);
const WALLET = { id: "reversal-wallet", revision: 1 };
const PACKAGE = { id: "reversal-package", revision: 1 };
const QUANTITY = 4;

describe("promotion source reversal on actual D1", () => {
  test("racing duplicate and different cumulative targets converge across all original effects", async () => {
    const fixture = await context({ multiple: true });
    const result = await Promise.all([1, 3, 2, 3, 4, 1].map((cumulativeQuantity, index) =>
      reverseFromSource({ ...reversal(fixture), cumulativeQuantity, requestKey: `notification-${index}` })));
    expect(result.every((item) => item.cumulativeQuantity >= item.requestedQuantity)).toBe(true);
    const final = await reverseFromSource({ ...reversal(fixture), cumulativeQuantity: 0, requestKey: "stale-zero" });
    expect(final).toMatchObject({ cumulativeQuantity: QUANTITY, reversed: 40, unrecovered: 0, requiresReview: false });
    expect(final.effects).toHaveLength(fixture.fulfillments.length);
    expect(final.effects).toEqual(expect.arrayContaining(fixture.fulfillments.map((fulfillment) => {
      const effect = fulfillment.effect.effect;
      if (effect.kind !== "credit_grant") {
        throw new Error("expected_credit_fixture");
      }
      return { grantId: fulfillment.grantId, effectId: effect.id, definition: effect.wallet, unit: "credit",
        desired: effect.amount * QUANTITY, reversed: effect.amount * QUANTITY, unrecovered: 0, held: 0, consumed: 0 };
    })));
    const buckets = (await fixture.ledger.listBuckets({ target: fixture.input.target })).items;
    expect(buckets).toHaveLength(2);
    expect(buckets.map((bucket) => bucket.grantId).sort())
      .toEqual(fixture.fulfillments.map((fulfillment) => fulfillment.grantId).sort());
    expect(buckets.every((bucket) => bucket.available === 0 && bucket.revoked)).toBe(true);
    await expect(grantFromSource({ ...fixture.input, runtime: fixture.runtime })).rejects.toThrow("source_canceled");
    await assertLedgerAgreement(fixture);
  });

  test("permanent receipts bind evidence and quantity while stale notifications deduct nothing", async () => {
    const fixture = await context();
    const input = { ...reversal(fixture), cumulativeQuantity: 2, requestKey: "refund-fact", evidenceId: "refund-id" };
    const first = await reverseFromSource(input);
    expect(first).toMatchObject({ cumulativeQuantity: 2, reversed: 20, requiresReview: false });
    expect(await reverseFromSource(input)).toEqual(first);
    await expect(reverseFromSource({ ...input, cumulativeQuantity: 3 })).rejects.toThrow("request_conflict");
    await expect(reverseFromSource({ ...input, evidenceId: "different-evidence" })).rejects.toThrow("request_conflict");
    await reverseFromSource({ ...reversal(fixture), cumulativeQuantity: 3, requestKey: "next-fact" });
    const stale = await reverseFromSource({ ...reversal(fixture), cumulativeQuantity: 1, requestKey: "out-of-order" });
    expect(stale).toMatchObject({ cumulativeQuantity: 3, reversed: 30 });
    // Lost responses still replay their original receipt, even after the high-water advances.
    expect(await reverseFromSource(input)).toEqual(first);
    await expect(reverseFromSource({ ...input, originalQuantity: QUANTITY + 1 })).rejects.toThrow("source_conflict");
    await expect(reverseFromSource({ ...input, target: { workspaceId: crypto.randomUUID() } })).rejects.toThrow("source_target_conflict");
    for (const cumulativeQuantity of [-1, 0.5, QUANTITY + 1]) {
      await expect(reverseFromSource({ ...reversal(fixture), cumulativeQuantity })).rejects.toThrow();
    }
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items[0]).toMatchObject({ available: 10, reversed: 30 });
    await assertLedgerAgreement(fixture);
  });

  test("only original available funds reverse; holds, consumption and other rewards remain intact", async () => {
    const fixture = await context();
    value(await fixture.ledger.consume({ ...usage(fixture), requestKey: "consume", upperBound: 15,
      charges: [{ kind: "credit", definition: WALLET, unit: "credit", amount: 15 }] }));
    const held = value(await fixture.ledger.reserve({ ...usage(fixture), requestKey: "hold", upperBound: 15,
      charges: [{ kind: "credit", definition: WALLET, unit: "credit", amount: 15 }] }));
    const other = { ...fixture.input, source: { kind: "promotion" as const, rewardId: crypto.randomUUID() } };
    const extra = await grantFromSource({ ...other, runtime: fixture.runtime });
    const otherGrantId = extra.fulfillments[0].grantId;
    const input = { ...reversal(fixture), cumulativeQuantity: 2, requestKey: "partial" };
    const first = await reverseFromSource(input);
    expect(first).toMatchObject({ reversed: 10, unrecovered: 10, held: 15, consumed: 15, requiresReview: true });
    value(await fixture.ledger.release({ ...usage(fixture), requestKey: "release", operationId: held.operationId,
      certification: { kind: "never_started", evidence: "job-never-dispatched" } }));
    expect(await reverseFromSource(input)).toEqual(first);
    expect(await reverseFromSource({ ...input, requestKey: "same-cumulative-new-fact" })).toMatchObject({ reversed: 10, unrecovered: 10 });
    let buckets = (await fixture.ledger.listBuckets({ target: fixture.input.target })).items;
    expect(buckets.find((bucket) => bucket.grantId !== otherGrantId)).toMatchObject({ available: 15, consumed: 15, reversed: 10 });
    expect(buckets.find((bucket) => bucket.grantId === otherGrantId)).toMatchObject({ available: 40, reversed: 0 });
    const full = await reverseFromSource({ ...reversal(fixture), cumulativeQuantity: QUANTITY, requestKey: "full" });
    expect(full).toMatchObject({ reversed: 25, unrecovered: 15, consumed: 15, requiresReview: true });
    buckets = (await fixture.ledger.listBuckets({ target: fixture.input.target })).items;
    expect(buckets.find((bucket) => bucket.grantId === otherGrantId)).toMatchObject({ available: 40, reversed: 0, revoked: false });
    await assertLedgerAgreement(fixture);
  });

  test("expired rewards preserve amount and expiry and cannot be revived by replay", async () => {
    const fixture = await context();
    const grant = (await fixture.ledger.listGrants({ target: fixture.input.target })).items[0];
    expect(grant.expiresAt).not.toBeNull();
    fixture.runtime.now = grant.expiresAt!;
    const first = await reverseFromSource({ ...reversal(fixture), cumulativeQuantity: QUANTITY });
    expect(first).toMatchObject({ reversed: 0, unrecovered: 40, requiresReview: true });
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items[0])
      .toMatchObject({ available: 0, expired: 40, reversed: 0, expiresAt: grant.expiresAt });
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items[0])
      .toMatchObject({ grantId: grant.grantId, amount: 40, expiresAt: grant.expiresAt });
    await expect(grantFromSource({ ...fixture.input, runtime: fixture.runtime })).rejects.toThrow("source_canceled");
    expect(await reverseFromSource({ ...reversal(fixture), cumulativeQuantity: QUANTITY })).toEqual(first);
    await assertLedgerAgreement(fixture);
  });

  test("mixed packages and scheduled unissued sources return review without advancing quantity", async () => {
    const mixed = await context({ mixed: true });
    expect(await reverseFromSource({ ...reversal(mixed), cumulativeQuantity: 1 }))
      .toMatchObject({ cumulativeQuantity: 0, reversed: 0, requiresReview: true, code: "unsupported_effects" });
    expect((await mixed.ledger.listBuckets({ target: mixed.input.target })).items[0].available).toBe(40);
    const future = await context({ startsAt: NOW + 10_000 });
    expect(await reverseFromSource({ ...reversal(future), cumulativeQuantity: 1 }))
      .toMatchObject({ cumulativeQuantity: 0, requiresReview: true, code: "source_incomplete" });
    expect((await future.ledger.listGrants({ target: future.input.target })).items).toEqual([]);
    // The Reward owner must hold partial pre-issuance review; full cancellation has an atomic native closure.
    await revokeFromSource({ target: future.input.target, source: future.input.source, runtime: future.runtime });
    future.runtime.now = NOW + 10_001;
    await ensureDueGrants({ target: future.input.target, runtime: future.runtime });
    expect((await future.ledger.listGrants({ target: future.input.target })).items).toEqual([]);
    await assertLedgerAgreement(mixed);
  });

  test("a partially issued source cannot borrow matching effects from another source before hold and cancellation", async () => {
    const fixture = await context({ multiple: true, startsAt: NOW + 10_000 });
    fixture.runtime.now = fixture.input.startsAt;
    const issued = await executeFulfillment({ workspaceId: fixture.input.target.workspaceId,
      fulfillmentId: fixture.fulfillments[0].id, actorId: PROMOTION_SYSTEM_ACTOR_ID,
      reason: "fixture_first_effect", requestKey: "first-effect", runtime: fixture.runtime });
    expect(issued).toMatchObject({ id: fixture.fulfillments[0].id, status: "succeeded", grantId: expect.any(String) });
    const other = await grantFromSource({ ...fixture.input,
      source: { kind: "promotion", rewardId: crypto.randomUUID() }, runtime: fixture.runtime });
    const otherGrantIds = other.fulfillments.map((fulfillment) => fulfillment.grantId);
    expect(otherGrantIds).toHaveLength(2);
    const before = (await fixture.ledger.listBuckets({ target: fixture.input.target })).items;
    expect(before).toHaveLength(3);
    const incomplete = await reverseFromSource({ ...reversal(fixture), cumulativeQuantity: 1, requestKey: "incomplete-source" });
    expect(incomplete).toMatchObject({ cumulativeQuantity: 0, reversed: 0, effects: [], requiresReview: true, code: "source_incomplete" });
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items).toEqual(before);
    const held = await holdFromSource({ source: fixture.input.source, target: fixture.input.target, runtime: fixture.runtime });
    expect(held.fulfillments).toHaveLength(2);
    expect(held.fulfillments).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: issued.id, grantId: issued.grantId, status: "succeeded" }),
      expect.objectContaining({ id: fixture.fulfillments[1].id, grantId: null, status: "blocked", code: "source_held" }),
    ]));
    fixture.runtime.now += 1;
    expect(await ensureDueGrants({ target: fixture.input.target, runtime: fixture.runtime })).toBe(0);
    await expect(grantFromSource({ ...fixture.input, runtime: fixture.runtime })).rejects.toThrow("source_held");
    const canceled = await revokeFromSource({ source: fixture.input.source, target: fixture.input.target, runtime: fixture.runtime });
    expect(canceled.revocations).toEqual([{ grantId: issued.grantId, reversed: 28, held: 0, consumed: 0, requiresReview: false }]);
    const buckets = (await fixture.ledger.listBuckets({ target: fixture.input.target })).items;
    expect(buckets).toHaveLength(3);
    expect(buckets.find((bucket) => bucket.grantId === issued.grantId))
      .toMatchObject({ available: 0, reversed: 28, revoked: true, expiresAt: issued.effect.expiresAt });
    expect(buckets.filter((bucket) => otherGrantIds.includes(bucket.grantId)))
      .toEqual(before.filter((bucket) => otherGrantIds.includes(bucket.grantId)));
    const unissued = await getFulfillment({ workspaceId: fixture.input.target.workspaceId,
      fulfillmentId: fixture.fulfillments[1].id, runtime: fixture.runtime });
    expect(unissued).toMatchObject({ status: "canceled", grantId: null, effect: fixture.fulfillments[1].effect });
    await assertLedgerAgreement(fixture);
  });

  test("concurrent consumption and reversal conserve original units without a negative balance", async () => {
    const fixture = await context();
    await Promise.all([
      reverseFromSource({ ...reversal(fixture), cumulativeQuantity: 3, requestKey: "reverse-race" }),
      fixture.ledger.consume({ ...usage(fixture), requestKey: "consume-race", upperBound: 20,
        charges: [{ kind: "credit", definition: WALLET, unit: "credit", amount: 20 }] }),
    ]);
    const bucket = (await fixture.ledger.listBuckets({ target: fixture.input.target })).items[0];
    expect(bucket.available).toBeGreaterThanOrEqual(0);
    expect(bucket.available + bucket.consumed + bucket.reversed).toBe(40);
    const result = await reverseFromSource({ ...reversal(fixture), cumulativeQuantity: 3, requestKey: "observe" });
    expect(result.reversed + result.unrecovered).toBe(30);
    await assertLedgerAgreement(fixture);
  });

  test("full source revocation racing a cumulative reversal never restores or overdraws assets", async () => {
    const fixture = await context();
    await Promise.all([
      reverseFromSource({ ...reversal(fixture), cumulativeQuantity: QUANTITY }),
      revokeFromSource({ target: fixture.input.target, source: fixture.input.source, runtime: fixture.runtime }),
    ]);
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items[0])
      .toMatchObject({ available: 0, reversed: 40, revoked: true });
    expect(await readSourceReceipt({ runtime: fixture.runtime,
      requestKey: promotionSourceRequestKey({ rewardId: fixture.input.source.rewardId, phase: "revoke" }) })).not.toBeNull();
    await assertLedgerAgreement(fixture);
  });
});

async function context({ multiple = false, mixed = false, startsAt = NOW }: {
  multiple?: boolean;
  mixed?: boolean;
  startsAt?: number;
} = {}) {
  const feature = { id: "reversal-feature", revision: 1 };
  const document: CatalogDocument = { schemaVersion: 1,
    wallets: [{ ...WALLET, name: "Fixture credits", kind: "credit_wallet", scope: { kind: "workspace" },
      unit: { id: "credit", maximum: 1_000_000 }, consumption: "earliest_expiry_first" }],
    entitlements: mixed ? [{ ...feature, name: "Fixture feature", kind: "feature", scope: { kind: "workspace" }, combination: "union" }] : [],
    packages: [{ ...PACKAGE, name: "Fixture reward", kind: "package", effects: [
      ...((multiple ? [7, 3] : [10]).map((amount, index) => ({ id: `credit-${index}`, kind: "credit_grant" as const,
        wallet: WALLET, amount, schedule: { kind: "payment_once" as const }, eligibility: "explicit_grant" as const,
        expiry: { kind: "after_days" as const, days: 1 } }))),
      ...(mixed ? [{ id: "feature", kind: "feature" as const, entitlement: feature, validity: "grant_window" as const }] : []),
    ] }], products: [], meters: [], sales: [] };
  const runtime = createTestBillingRuntime({ database: env.D1_DB, registry: createCatalogRegistry(document), now: NOW });
  const { db } = createTestBillingContext(runtime);
  const [user] = await db.insert(userTable).values({
    email: `${crypto.randomUUID()}@example.test`, emailVerified: true, emailVerifiedAt: new Date(NOW), bannedAt: null,
  }).returning({ id: userTable.id });
  const [team] = await db.insert(teamTable).values({
    name: "Reversal fixture", slug: crypto.randomUUID(), personalOwnerId: user.id,
  }).returning({ id: teamTable.id });
  const input: GrantFromSourceInput = { source: { kind: "promotion", rewardId: crypto.randomUUID() },
    target: { workspaceId: team.id }, packageRef: PACKAGE, quantity: QUANTITY, startsAt, expiresAt: NOW + 60_000 };
  const { fulfillments } = await grantFromSource({ ...input, runtime });
  return { input, runtime, fulfillments, ledger: createBillingLedger({ repo: createBillingLedgerRepo({ db: createTestBillingContext(runtime).db }), now: () => runtime.now }) };
}

function reversal(fixture: Awaited<ReturnType<typeof context>>) {
  return { target: fixture.input.target, source: fixture.input.source, originalQuantity: QUANTITY, runtime: fixture.runtime };
}

function usage(fixture: Awaited<ReturnType<typeof context>>) {
  return { target: fixture.input.target, actor: { kind: "system" as const, id: "fixture-executor" }, reason: "fixture-usage",
    correlationId: "fixture-job", businessOperation: "fixture", meter: { id: "fixture-meter", revision: 1 } };
}

async function assertLedgerAgreement(fixture: Awaited<ReturnType<typeof context>>) {
  const records = await createTestBillingContext(fixture.runtime).db.$client.prepare(`SELECT b."bucketId", b."grantId", b.available, b.held, b.consumed, b.expired, b.reversed,
      g.amount AS "grantAmount", g."sourceId", g."sourceKind", s."sourceRecordId", g."sourceRecordId" AS "grantSourceRecordId",
      g."scopeKey" AS "grantScope", s."scopeKey" AS "sourceScope", s."sourceId" AS "recordSourceId", s."sourceKind" AS "recordSourceKind",
      COUNT(l."entryId") AS "ledgerEntries",
      SUM(CASE WHEN l."entryId" IS NOT NULL AND (l."scopeKey" <> b."scopeKey" OR e."eventId" IS NULL
        OR e."scopeKey" <> b."scopeKey" OR (e."grantId" IS NOT NULL AND e."grantId" <> b."grantId")
        OR (e."sourceId" IS NOT NULL AND e."sourceId" <> g."sourceId")) THEN 1 ELSE 0 END) AS "identityErrors",
      SUM(l."availableDelta") AS "ledgerAvailable", SUM(l."heldDelta") AS "ledgerHeld", SUM(l."consumedDelta") AS "ledgerConsumed",
      SUM(l."expiredDelta") AS "ledgerExpired", SUM(l."reversedDelta") AS "ledgerReversed"
    FROM billing_bucket b LEFT JOIN billing_grant g ON g."grantId" = b."grantId" AND g."scopeKey" = b."scopeKey"
      AND g."definitionId" = b."definitionId" AND g."definitionRevision" = b."definitionRevision" AND g.unit = b.unit
      AND g."startsAt" = b."startsAt" AND g."expiresAt" IS b."expiresAt"
    LEFT JOIN billing_source s ON s."sourceRecordId" = g."sourceRecordId" AND s."sourceKey" = g."sourceKey"
    LEFT JOIN billing_ledger l ON l."bucketId" = b."bucketId"
    LEFT JOIN billing_event e ON e."eventId" = l."eventId"
    WHERE b."scopeKey" = ? GROUP BY b."bucketId"`).bind(targetKey(fixture.input.target)).all<{
      bucketId: string; grantId: string; grantAmount: number; sourceId: string; sourceKind: string;
      sourceRecordId: string; grantSourceRecordId: string; grantScope: string; sourceScope: string;
      recordSourceId: string; recordSourceKind: string; ledgerEntries: number; identityErrors: number;
      available: number; held: number; consumed: number; expired: number; reversed: number;
      ledgerAvailable: number; ledgerHeld: number; ledgerConsumed: number; ledgerExpired: number; ledgerReversed: number;
    }>();
  const buckets = (await fixture.ledger.listBuckets({ target: fixture.input.target })).items;
  expect(buckets.length).toBeGreaterThan(0);
  expect(records.results.map((row) => row.bucketId).sort()).toEqual(buckets.map((bucket) => bucket.bucketId).sort());
  for (const row of records.results) {
    expect(row).toMatchObject({ grantId: buckets.find((bucket) => bucket.bucketId === row.bucketId)?.grantId,
      sourceRecordId: expect.any(String), grantSourceRecordId: row.sourceRecordId,
      sourceKind: "promotion", recordSourceKind: "promotion", recordSourceId: row.sourceId,
      grantScope: targetKey(fixture.input.target), sourceScope: targetKey(fixture.input.target), identityErrors: 0 });
    expect(row.ledgerEntries).toBeGreaterThan(0);
    expect([row.available, row.held, row.consumed, row.expired, row.reversed])
      .toEqual([row.ledgerAvailable, row.ledgerHeld, row.ledgerConsumed, row.ledgerExpired, row.ledgerReversed]);
    expect(row.available + row.held + row.consumed + row.expired + row.reversed).toBe(row.grantAmount);
  }
}

function value<T>(result: LedgerResult<T>): T {
  if (!result.ok) {
    throw new Error(result.code);
  }
  return result.value;
}
