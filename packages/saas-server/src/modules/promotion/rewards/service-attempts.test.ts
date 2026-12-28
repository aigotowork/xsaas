import { createBillingSourceAssetRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
/** @aiPurpose Fence stale Reward completions while native Billing preserves the original source and assets. */
import type { PromotionRewardBilling } from "./contracts";
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
import { createD1PromotionRewardsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createApplicationPromotionRewardAssets } from "@xsaas/saas-server/composition/promotion/assets.ts";
import { afterEach, describe, expect, test, vi } from "vitest";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { promotionRewardTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { userTable, teamTable } from "@xsaas/app/db/schema.ts";
import { billingBalanceTable, billingBucketTable, billingCommerceRequestTable, billingEventTable, billingFulfillmentAttemptTable, billingFulfillmentTable, billingGrantTable, billingLedgerTable, billingReceiptTable, billingSourceTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { grantFromSource, holdFromSource, revokeFromSource, reverseFromSource, type GrantFromSourceInput, type GrantResult } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import { createSqliteD1 } from "@xsaas/app/tests/fixtures/sqlite-d1.ts";
import { createPromotionRewardsService } from "./service";

vi.mock("server-only", () => ({}));

const NOW = Date.UTC(2028, 0, 31);
const DAY = 86_400_000;
const PACKAGE = { id: "attempt-credit", revision: 1 };
const WALLET = { id: "attempt-wallet", revision: 1 };
let fixture: Awaited<ReturnType<typeof createAttemptFixture>>;

afterEach(() => fixture.sqlite.close());

describe("Reward attempt completion ownership with native Billing SQL", () => {
  test.each(["success", "lost_response", "blocked_error"] as const)("A late %s cannot complete B's processing slot", async (staleOutcome) => {
    fixture = await createAttemptFixture({ staleOutcome });
    const command = { rewardId: fixture.reward.rewardId };
    const first = fixture.firstWorker.fulfill(command);
    await fixture.stages[0].arrived.promise;
    const firstLease = (await fixture.row())!;
    const assets = await assertOriginalAssets();
    fixture.setNow(firstLease.nextAttemptAt - 1);
    expect(await fixture.nextWorker.recover()).toMatchObject({ examined: 0 });
    fixture.setNow(firstLease.nextAttemptAt);
    const second = fixture.nextWorker.recover();
    try {
      await fixture.stages[1].arrived.promise;
      const successor = (await fixture.row())!;
      expect(successor).toMatchObject({ status: "processing", attemptCount: 2, fulfillmentIds: [], lastError: null });
      expect(successor.nextAttemptAt).toBeGreaterThan(firstLease.nextAttemptAt);
      fixture.stages[0].resume.resolve();
      expect(await first).toMatchObject({ status: "processing", fulfillmentIds: [] });
      expect(await fixture.row()).toEqual(successor);
      expect(await assetFacts()).toEqual(assets);
      fixture.stages[1].resume.resolve();
      expect(await second).toMatchObject({ examined: 1, succeeded: 1, pending: 0, blocked: 0 });
      expect(await fixture.row()).toMatchObject({ status: "succeeded", attemptCount: 2,
        fulfillmentIds: [assets.fulfillments[0].id], lastError: null, startsAt: NOW, expiresAt: NOW + 2 * DAY });
      expect(fixture.inputs).toEqual([fixture.input, fixture.input]);
      expect(await assertOriginalAssets()).toEqual(assets);
      expect(await fixture.nextWorker.retry(command)).toMatchObject({ status: "succeeded", fulfillmentIds: [assets.fulfillments[0].id] });
      expect(await fixture.nextWorker.recover()).toMatchObject({ examined: 0 });
      expect(fixture.inputs).toHaveLength(2);
      expect(await assetFacts()).toEqual(assets);
    } finally {
      for (const stage of fixture.stages) {
        stage.resume.resolve();
      }
      await Promise.all([first, second]);
    }
  });

  test.each([
    { command: "hold", staleOutcome: "success" },
    { command: "hold", staleOutcome: "lost_response" },
    { command: "cancel", staleOutcome: "success" },
    { command: "cancel", staleOutcome: "lost_response" },
  ] as const)("$command dominates A's late $staleOutcome and B's late success", async ({ command, staleOutcome }) => {
    fixture = await createAttemptFixture({ staleOutcome });
    const input = { rewardId: fixture.reward.rewardId };
    const first = fixture.firstWorker.fulfill(input);
    await fixture.stages[0].arrived.promise;
    const assets = await assertOriginalAssets();
    fixture.setNow((await fixture.row())!.nextAttemptAt);
    const second = fixture.nextWorker.recover();
    try {
      await fixture.stages[1].arrived.promise;
      await fixture.nextWorker[command](input);
      const stopped = await fixture.row();
      expect(stopped).toMatchObject({ status: command === "hold" ? "blocked" : "canceled", attemptCount: 2,
        fulfillmentIds: [assets.fulfillments[0].id], lastError: command === "hold" ? "source_held" : null });
      const stoppedAssets = await assetFacts();
      expect(stoppedAssets.grants.map((grant) => grant.grantId)).toEqual([assets.grants[0].grantId]);
      expect(stoppedAssets.buckets.map((bucket) => bucket.bucketId)).toEqual([assets.buckets[0].bucketId]);
      expect(stoppedAssets.sources).toEqual(assets.sources);
      expect(stoppedAssets.buckets[0]).toMatchObject({ available: command === "hold" ? 6 : 0,
        reversed: command === "hold" ? 0 : 6, held: 0, consumed: 0, expired: 0 });
      fixture.stages[0].resume.resolve();
      await first;
      fixture.stages[1].resume.resolve();
      await second;
      expect(await fixture.row()).toEqual(stopped);
      expect(await assetFacts()).toEqual(stoppedAssets);
      await fixture.nextWorker.retry(input);
      expect(await fixture.nextWorker.recover()).toMatchObject({ examined: 0 });
      expect(await fixture.row()).toEqual(stopped);
      expect(await assetFacts()).toEqual(stoppedAssets);
      expect(fixture.inputs).toEqual([fixture.input, fixture.input]);
      assertConservation(stoppedAssets);
    } finally {
      for (const stage of fixture.stages) {
        stage.resume.resolve();
      }
      await Promise.all([first, second]);
    }
  });
});

async function createAttemptFixture({ staleOutcome }: { staleOutcome: "success" | "lost_response" | "blocked_error" }) {
  const { sqlite, database } = createSqliteD1({ tables: [promotionRewardTable, userTable, teamTable,
    billingBalanceTable, billingBucketTable, billingCommerceRequestTable, billingEventTable, billingFulfillmentAttemptTable,
    billingFulfillmentTable, billingGrantTable, billingLedgerTable, billingReceiptTable, billingSourceTable] });
  const db = drizzle(database.withSession("first-primary"));
  const user = await db.insert(userTable).values({ email: `${crypto.randomUUID()}@example.com`, emailVerified: true, emailVerifiedAt: new Date(NOW) }).returning().get();
  const workspace = await db.insert(teamTable).values({ name: "Attempt fixture", slug: crypto.randomUUID(), personalOwnerId: user.id }).returning().get();
  const reward = await db.insert(promotionRewardTable).values({ claimId: crypto.randomUUID(), campaignId: "campaign", campaignRevision: 1,
    ruleKey: "gift", sourceKind: "verification", sourceId: user.id, targetUserId: user.id, workspaceId: workspace.id,
    packageId: PACKAGE.id, packageRevision: PACKAGE.revision, quantity: 3, budgetUnits: 3, startsAt: NOW, expiresAt: NOW + 2 * DAY,
    occurrence: 0, status: "pending", fulfillmentIds: [], attemptCount: 0, nextAttemptAt: NOW, createdAt: NOW, updatedAt: NOW }).returning().get();
  const registry = createCatalogRegistry({ schemaVersion: 1, entitlements: [], wallets: [{ ...WALLET, name: "Fixture credits",
    kind: "credit_wallet", scope: { kind: "workspace" }, unit: { id: "credit", maximum: 100 }, consumption: "earliest_expiry_first" }],
    packages: [{ ...PACKAGE, kind: "package", name: "Fixture gift", effects: [{ id: "credit", kind: "credit_grant", wallet: WALLET,
      amount: 2, eligibility: "explicit_grant", schedule: { kind: "payment_once" }, expiry: { kind: "after_days", days: 2 } }] }],
    products: [], meters: [], sales: [] });
  let timestamp = NOW;
  const runtime = () => createTestBillingRuntime({ database, registry, now: timestamp });
  const stages = [0, 1].map(() => ({ arrived: Promise.withResolvers<GrantResult>(), resume: Promise.withResolvers<void>() }));
  const inputs: GrantFromSourceInput[] = [];
  const billing: PromotionRewardBilling = {
    async grant(input: GrantFromSourceInput) {
      const index = inputs.length;
      inputs.push(input);
      const result = await grantFromSource({ ...input, runtime: runtime() });
      const stage = stages[index];
      if (stage) {
        stage.arrived.resolve(result);
        await stage.resume.promise;
      }
      if (index === 0 && staleOutcome !== "success") {
        throw new Error(staleOutcome === "lost_response" ? "lost_grant_response" : "catalog_late_completion_fault");
      }
      return result;
    },
    hold: (input) => holdFromSource({ ...input, runtime: runtime() }),
    revoke: (input) => revokeFromSource({ ...input, runtime: runtime() }),
    reverse: (input) => reverseFromSource({ ...input, runtime: runtime() }),
  };
  return { sqlite, db, reward, stages, inputs,
    input: { source: { kind: "promotion", rewardId: reward.rewardId }, target: { workspaceId: workspace.id },
      packageRef: PACKAGE, quantity: reward.quantity, startsAt: reward.startsAt, expiresAt: reward.expiresAt },
    firstWorker: createPromotionRewardsService({ repo: createD1PromotionRewardsRepo({ database: database.withSession("first-primary") }), assets: createApplicationPromotionRewardAssets({ repo: createBillingSourceAssetRepo({ db }), runtime }), now: () => timestamp, billing: billing }),
    nextWorker: createPromotionRewardsService({ repo: createD1PromotionRewardsRepo({ database: database.withSession("first-primary") }), assets: createApplicationPromotionRewardAssets({ repo: createBillingSourceAssetRepo({ db }), runtime }), now: () => timestamp, billing: billing }),
    row: () => db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, reward.rewardId)).get(),
    setNow(value: number) {
      timestamp = value;
    },
  };
}

async function assertOriginalAssets() {
  const facts = await assetFacts();
  expect(facts.sources).toHaveLength(1);
  expect(facts.grants).toHaveLength(1);
  expect(facts.buckets).toHaveLength(1);
  expect(facts.fulfillments).toHaveLength(1);
  expect(facts.ledger).toHaveLength(1);
  const { reward } = fixture;
  const grant = facts.grants[0];
  const fulfillment = facts.fulfillments[0];
  expect(facts.sources[0]).toMatchObject({ sourceKind: "promotion", sourceId: reward.rewardId,
    sourceRecordId: grant.sourceRecordId, sourceKey: grant.sourceKey, workspaceId: reward.workspaceId });
  expect(grant).toMatchObject({ sourceKind: "promotion", sourceId: reward.rewardId, workspaceId: reward.workspaceId,
    packageId: PACKAGE.id, packageRevision: PACKAGE.revision, amount: 6, startsAt: reward.startsAt, expiresAt: reward.expiresAt });
  expect(facts.buckets[0]).toMatchObject({ grantId: grant.grantId, available: 6, held: 0, consumed: 0, expired: 0, reversed: 0,
    startsAt: grant.startsAt, expiresAt: grant.expiresAt });
  expect(fulfillment).toMatchObject({ sourceKind: "promotion", sourceId: reward.rewardId, grantId: grant.grantId,
    status: "succeeded", effectKey: grant.sourceKey, dueAt: reward.startsAt, expiresAt: reward.expiresAt });
  expect(fulfillment.effectSnapshot).toMatchObject({ sourceKind: "promotion", sourceId: reward.rewardId,
    actorId: "system:promotion", quantity: reward.quantity, target: fixture.input.target, packageRef: PACKAGE,
    startsAt: reward.startsAt, expiresAt: reward.expiresAt });
  expect(facts.events.find((event) => event.type === "credits.granted")).toMatchObject({ actorKind: "system", actorId: "system:promotion",
    sourceId: reward.rewardId, grantId: grant.grantId, fulfillmentId: fulfillment.id, correlationId: fulfillment.id });
  assertConservation(facts);
  return facts;
}

function assertConservation(facts: Awaited<ReturnType<typeof assetFacts>>) {
  for (const bucket of facts.buckets) {
    const entries = facts.ledger.filter((entry) => entry.bucketId === bucket.bucketId);
    expect(entries.length).toBeGreaterThan(0);
    for (const component of ["available", "held", "consumed", "expired", "reversed"] as const) {
      expect(bucket[component]).toBe(entries.reduce((sum, entry) => sum + entry[`${component}Delta`], 0));
    }
    expect(bucket.available + bucket.held + bucket.consumed + bucket.expired + bucket.reversed).toBe(6);
  }
}

async function assetFacts() {
  const [sources, grants, buckets, fulfillments, ledger, events, receipts] = await Promise.all([
    fixture.db.select().from(billingSourceTable).orderBy(billingSourceTable.sourceRecordId),
    fixture.db.select().from(billingGrantTable).orderBy(billingGrantTable.grantId),
    fixture.db.select().from(billingBucketTable).orderBy(billingBucketTable.bucketId),
    fixture.db.select().from(billingFulfillmentTable).orderBy(billingFulfillmentTable.id),
    fixture.db.select().from(billingLedgerTable).orderBy(billingLedgerTable.entryId),
    fixture.db.select().from(billingEventTable).orderBy(billingEventTable.eventId),
    fixture.db.select().from(billingReceiptTable).orderBy(billingReceiptTable.receiptId),
  ]);
  return { sources, grants, buckets, fulfillments, ledger, events, receipts };
}
