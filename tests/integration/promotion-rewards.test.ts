import { createBillingLedgerRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
/** @aiPurpose Accept persisted Promotion Reward delivery and crash recovery against real D1 and native Billing. */
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
import { env } from "cloudflare:workers";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { afterEach, describe, expect, test } from "vitest";
import { promotionCampaignTable, promotionClaimTable, promotionRewardTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { billingBucketTable, billingCommerceRequestTable, billingEventTable, billingFulfillmentTable, billingGrantTable, billingLedgerTable, billingSourceTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { createCatalogRegistry, type CatalogDocument } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { grantFromSource, holdFromSource, revokeFromSource, reverseFromSource, type GrantFromSourceInput, type GrantResult } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import { createBillingLedger, PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { createApplicationPromotionRewards } from "@xsaas/saas-server/composition/promotion/billing.ts";
import type { PromotionRewardBilling } from "@xsaas/saas-server/modules/promotion/rewards/contracts.ts";
import { planRewardOccurrences } from "@xsaas/saas-server/modules/promotion/rewards/planning.ts";
import type { CampaignTerms, PromotionActor } from "@xsaas/saas-server/modules/promotion/contracts.ts";

const START = Date.UTC(2028, 0, 31);
const DAY = 86_400_000;
const PACKAGE = { id: "reward-package", revision: 1 };
const WALLET = { id: "fixture-credits", revision: 1 };
const BUCKET_COMPONENTS = ["available", "held", "consumed", "expired", "reversed"] as const;
const closeFixtureRewards: Array<() => Promise<unknown>> = [];

afterEach(async () => {
  // Recovery sweeps all Rewards; close this case's promises so later cases cannot recover them.
  for (const close of closeFixtureRewards.splice(0)) {
    await close();
  }
});

describe("persisted Promotion Reward through real Billing D1", () => {
  test("duplicate dispatch issues once under promotion/system source without a paid purchase", async () => {
    const fixture = await rewardFixture();
    const id = fixture.rewards[0].rewardId;
    await Promise.all([fixture.service.fulfill({ rewardId: id }), fixture.service.fulfill({ rewardId: id })]);
    await fixture.service.retry({ rewardId: id });
    const issued = await fixture.ledger.listGrants({ target: fixture.target });
    expect(issued.items).toHaveLength(1);
    expect(issued.items[0]).toMatchObject({ sourceKind: "promotion", sourceId: id, amount: 3, startsAt: START, expiresAt: START + 2 * DAY });
    expect((await fixture.service.getMine({ actor: fixture.actor, rewardId: id }))?.displayState).toBe("credited");
    expect(await fixture.service.getMine({ actor: { ...fixture.actor, personalWorkspaceId: "another-workspace" }, rewardId: id })).toBeNull();
    expect(await fixture.service.getMine({ actor: { ...fixture.actor, userId: "another-user" }, rewardId: id })).toBeNull();
    const events = await fixture.ledger.listEvents({ target: fixture.target });
    expect(events.items.find((event) => event.type === "credits.granted")?.actor).toEqual({ kind: "system", id: "system:promotion" });
    await assertIssuedReward({ fixture, rewardId: id });
  });

  test("lost Billing response recovers the same fulfillment and source grant", async () => {
    const fixture = await rewardFixture({ loseFirstGrantResponse: true });
    const id = fixture.rewards[0].rewardId;
    expect((await fixture.service.fulfill({ rewardId: id }))?.status).toBe("pending");
    const original = await fixture.db.select().from(billingFulfillmentTable).where(and(eq(billingFulfillmentTable.sourceKind, "promotion"), eq(billingFulfillmentTable.sourceId, id)));
    expect(original).toHaveLength(1);
    expect(original[0].grantId).not.toBeNull();
    fixture.setNow(START + 60_001);
    expect((await fixture.service.recover()).succeeded).toBe(1);
    const first = await fixture.service.getMine({ actor: fixture.actor, rewardId: id });
    expect(first?.status).toBe("succeeded");
    expect(first?.fulfillmentIds).toHaveLength(1);
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toHaveLength(1);
    const recovered = await assertIssuedReward({ fixture, rewardId: id });
    expect(recovered).toMatchObject({ fulfillmentId: original[0].id, grantId: original[0].grantId });
  });

  test("a stale blocked completion cannot consume the successor's funded processing attempt", async () => {
    const stages = [0, 1].map(() => ({ arrived: Promise.withResolvers<GrantResult>(), resume: Promise.withResolvers<void>() }));
    const inputs: GrantFromSourceInput[] = [];
    const fixture = await rewardFixture({
      async onGrantResult({ input, result }) {
        const index = inputs.length;
        inputs.push(input);
        const stage = stages[index];
        if (stage) {
          stage.arrived.resolve(result);
          await stage.resume.promise;
        }
        if (index === 0) {
          throw new Error("catalog_late_completion_fault");
        }
      },
    });
    const reward = fixture.rewards[0];
    const command = { rewardId: reward.rewardId };
    const nextWorker = fixture.createWorker();
    const readReward = () => fixture.db.select().from(promotionRewardTable)
      .where(eq(promotionRewardTable.rewardId, reward.rewardId)).get();
    async function readAssets() {
      const [sources, grants, buckets, fulfillments, ledger, events, receipts] = await Promise.all([
        fixture.db.select().from(billingSourceTable).where(eq(billingSourceTable.workspaceId, fixture.target.workspaceId))
          .orderBy(billingSourceTable.sourceRecordId),
        fixture.db.select().from(billingGrantTable).where(eq(billingGrantTable.workspaceId, fixture.target.workspaceId))
          .orderBy(billingGrantTable.grantId),
        fixture.db.select().from(billingBucketTable).where(eq(billingBucketTable.workspaceId, fixture.target.workspaceId))
          .orderBy(billingBucketTable.bucketId),
        fixture.db.select().from(billingFulfillmentTable).where(eq(billingFulfillmentTable.workspaceId, fixture.target.workspaceId))
          .orderBy(billingFulfillmentTable.id),
        fixture.db.select().from(billingLedgerTable).where(eq(billingLedgerTable.workspaceId, fixture.target.workspaceId))
          .orderBy(billingLedgerTable.entryId),
        fixture.db.select().from(billingEventTable).where(eq(billingEventTable.workspaceId, fixture.target.workspaceId))
          .orderBy(billingEventTable.eventId),
        fixture.db.select().from(billingCommerceRequestTable).where(eq(billingCommerceRequestTable.workspaceId, fixture.target.workspaceId))
          .orderBy(billingCommerceRequestTable.id),
      ]);
      return { sources, grants, buckets, fulfillments, ledger, events, receipts };
    }
    const first = fixture.service.fulfill(command);
    let second: ReturnType<typeof nextWorker.fulfill> | undefined;
    try {
      const funded = await Promise.race([stages[0].arrived.promise, first.then(() => {
        throw new Error("first_worker_completed_before_billing_pause");
      })]);
      expect(funded.fulfillments).toHaveLength(1);
      expect(funded.fulfillments[0]).toMatchObject({ status: "succeeded", sourceId: reward.rewardId });
      const firstLease = (await readReward())!;
      expect(firstLease).toMatchObject({ status: "processing", attemptCount: 1, fulfillmentIds: [], lastError: null });
      const original = await readAssets();
      expect(original.sources).toHaveLength(1);
      expect(original.grants).toHaveLength(1);
      expect(original.buckets).toHaveLength(1);
      expect(original.fulfillments).toHaveLength(1);
      expect(original.ledger).toHaveLength(1);
      expect(original.buckets[0]).toMatchObject({ available: fixture.quantity, held: 0, consumed: 0, expired: 0, reversed: 0 });
      expect(funded.fulfillments[0]).toMatchObject({ id: original.fulfillments[0].id, grantId: original.grants[0].grantId });

      fixture.setNow(firstLease.nextAttemptAt);
      second = nextWorker.fulfill(command);
      const replayed = await Promise.race([stages[1].arrived.promise, second.then(() => {
        throw new Error("successor_completed_before_billing_pause");
      })]);
      expect(replayed).toEqual(funded);
      const successor = (await readReward())!;
      expect(successor).toMatchObject({ status: "processing", attemptCount: 2, fulfillmentIds: [], lastError: null });
      expect(successor.nextAttemptAt).toBeGreaterThan(firstLease.nextAttemptAt);
      expect(await readAssets()).toEqual(original);
      stages[0].resume.resolve();
      expect(await first).toMatchObject({ status: "processing", fulfillmentIds: [] });
      expect(await readReward()).toEqual(successor);
      expect(await readAssets()).toEqual(original);

      stages[1].resume.resolve();
      expect(await second).toMatchObject({ status: "succeeded", fulfillmentIds: [original.fulfillments[0].id] });
      const succeeded = await readReward();
      expect(succeeded).toMatchObject({ status: "succeeded", attemptCount: 2, lastError: null,
        fulfillmentIds: [original.fulfillments[0].id], startsAt: reward.startsAt, expiresAt: reward.expiresAt });
      expect(await assertIssuedReward({ fixture, rewardId: reward.rewardId })).toEqual({
        sourceRecordId: original.sources[0].sourceRecordId, grantId: original.grants[0].grantId,
        bucketId: original.buckets[0].bucketId, fulfillmentId: original.fulfillments[0].id,
      });
      await nextWorker.retry(command);
      expect(await readReward()).toEqual(succeeded);
      expect(await readAssets()).toEqual(original);
      const input = { source: { kind: "promotion", rewardId: reward.rewardId }, target: fixture.target,
        packageRef: PACKAGE, quantity: reward.quantity, startsAt: reward.startsAt, expiresAt: reward.expiresAt };
      expect(inputs).toEqual([input, input]);
    } finally {
      for (const stage of stages) {
        stage.resume.resolve();
      }
      await Promise.allSettled([first, ...(second ? [second] : [])]);
    }
  });

  test("finite delayed catch-up retains original expiries and never revives old credit", async () => {
    const fixture = await rewardFixture({ occurrences: 3 });
    fixture.setNow(START + 10 * DAY);
    expect((await fixture.service.recover({ limit: 2 })).examined).toBe(2);
    expect((await fixture.service.recover({ limit: 2 })).examined).toBe(1);
    expect((await fixture.service.recover()).examined).toBe(0);
    const issued = (await fixture.ledger.listGrants({ target: fixture.target })).items;
    expect(issued.map((grant) => grant.startsAt).sort()).toEqual([START, START + DAY, START + 2 * DAY]);
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0].available).toBe(0);
    expect((await fixture.service.listMine({ actor: fixture.actor })).items.every((reward) => reward.displayState === "expired")).toBe(true);
    const assets = [];
    for (const reward of fixture.rewards) {
      assets.push(await assertIssuedReward({ fixture, rewardId: reward.rewardId }));
    }
    expect(new Set(assets.map((asset) => asset.sourceRecordId)).size).toBe(3);
    expect(new Set(assets.map((asset) => asset.bucketId)).size).toBe(3);
  });

  test("PB-WELCOME-02: exact seven daily grants of twenty keep their original windows through late recovery", async () => {
    const fixture = await rewardFixture({ occurrences: 7, quantity: 20 });
    const rewards = [...fixture.rewards].sort((left, right) => left.occurrence - right.occurrence);
    expect(rewards.map((reward) => [reward.occurrence, reward.startsAt, reward.quantity, reward.budgetUnits]))
      .toEqual([0, 1, 2, 3, 4, 5, 6].map((occurrence) => [occurrence, START + occurrence * DAY, 20, 20]));
    expect(await fixture.db.select().from(promotionClaimTable).where(eq(promotionClaimTable.claimId, fixture.claimId)).get())
      .toMatchObject({ budgetUnits: 140 });
    const identities = [];
    const availableBeforeDue = [0, 20, 40, 40, 40, 40, 40];
    for (const reward of rewards) {
      const dueAt = START + reward.occurrence * DAY;
      fixture.setNow(dueAt - 1);
      await fixture.service.recover();
      expect(await fixture.db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, reward.rewardId)).get())
        .toMatchObject({ status: "pending", attemptCount: 0, fulfillmentIds: [], startsAt: dueAt, quantity: 20 });
      expect(await fixture.db.select().from(billingFulfillmentTable).where(and(eq(billingFulfillmentTable.sourceKind, "promotion"),
        eq(billingFulfillmentTable.sourceId, reward.rewardId)))).toEqual([]);
      const before = await fixture.ledger.listGrants({ target: fixture.target });
      expect(before.items).toHaveLength(reward.occurrence);
      expect((await fixture.ledger.getBalanceSummary({ target: fixture.target })).reduce((sum, balance) => sum + balance.available, 0))
        .toBe(availableBeforeDue[reward.occurrence]);

      fixture.setNow(dueAt);
      const responseLost = reward.occurrence === 6;
      if (responseLost) {
        fixture.loseNextGrantResponse();
      }
      await fixture.service.recover();
      expect((await fixture.service.getMine({ actor: fixture.actor, rewardId: reward.rewardId }))?.status)
        .toBe(responseLost ? "pending" : "succeeded");
      const identity = await assertIssuedReward({ fixture, rewardId: reward.rewardId, responseLost });
      identities.push(identity);
      const grants = (await fixture.ledger.listGrants({ target: fixture.target })).items;
      expect(grants).toHaveLength(reward.occurrence + 1);
      expect(grants.find((grant) => grant.grantId === identity.grantId)).toMatchObject({ sourceId: reward.rewardId,
        sourceKind: "promotion", amount: 20, startsAt: dueAt, expiresAt: dueAt + 2 * DAY });
      expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0].available)
        .toBe(reward.occurrence === 0 ? 20 : 40);
      if (!responseLost) {
        await fixture.service.retry({ rewardId: reward.rewardId });
        expect(await assertIssuedReward({ fixture, rewardId: reward.rewardId })).toEqual(identity);
      }
    }
    expect(new Set(identities.map((identity) => identity.sourceRecordId)).size).toBe(7);
    expect(new Set(identities.map((identity) => identity.grantId)).size).toBe(7);
    expect(new Set(identities.map((identity) => identity.bucketId)).size).toBe(7);
    const fundedBuckets = await fixture.db.select().from(billingBucketTable).where(eq(billingBucketTable.workspaceId, fixture.target.workspaceId))
      .orderBy(billingBucketTable.bucketId);
    const fundedLedger = await fixture.db.select().from(billingLedgerTable).where(eq(billingLedgerTable.workspaceId, fixture.target.workspaceId))
      .orderBy(billingLedgerTable.entryId);
    expect(fundedBuckets).toHaveLength(7);
    expect(fundedLedger).toHaveLength(7);
    expect(fundedLedger.reduce((sum, entry) => sum + entry.availableDelta, 0)).toBe(140);

    for (const now of [START + 9 * DAY, START + 30 * DAY]) {
      fixture.setNow(now);
      await fixture.service.recover();
      for (const reward of rewards) {
        await fixture.service.retry({ rewardId: reward.rewardId });
        expect(await assertIssuedReward({ fixture, rewardId: reward.rewardId })).toEqual(identities[reward.occurrence]);
      }
      const grants = (await fixture.ledger.listGrants({ target: fixture.target })).items;
      expect(grants.map((grant) => grant.grantId).sort()).toEqual(identities.map((identity) => identity.grantId).sort());
      expect(grants.reduce((sum, grant) => sum + grant.amount, 0)).toBe(140);
      expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0].available).toBe(0);
      const history = await fixture.service.listMine({ actor: fixture.actor });
      expect(history.items).toHaveLength(7);
      expect(history.items.every((reward) => reward.status === "succeeded" && reward.displayState === "expired")).toBe(true);
      expect(await fixture.db.select().from(billingBucketTable).where(eq(billingBucketTable.workspaceId, fixture.target.workspaceId))
        .orderBy(billingBucketTable.bucketId)).toEqual(fundedBuckets);
      expect(await fixture.db.select().from(billingLedgerTable).where(eq(billingLedgerTable.workspaceId, fixture.target.workspaceId))
        .orderBy(billingLedgerTable.entryId)).toEqual(fundedLedger);
    }
    expect(await fixture.db.select().from(promotionRewardTable).where(eq(promotionRewardTable.claimId, fixture.claimId)))
      .toHaveLength(7);
  }, 30_000);

  test("PB-WELCOME-02: holding one finite batch cannot keep it active at expiry or duplicate later occurrences", async () => {
    const fixture = await rewardFixture({ occurrences: 3 });
    const first = fixture.rewards.find((reward) => reward.occurrence === 0)!;
    const second = fixture.rewards.find((reward) => reward.occurrence === 1)!;
    const third = fixture.rewards.find((reward) => reward.occurrence === 2)!;
    await fixture.service.fulfill({ rewardId: first.rewardId });
    const original = await assertIssuedReward({ fixture, rewardId: first.rewardId });
    fixture.setNow(second.startsAt);
    await fixture.service.fulfill({ rewardId: second.rewardId });
    const expiresAt = first.startsAt + 2 * DAY;
    fixture.setNow(expiresAt - 1);
    await fixture.service.hold({ rewardId: first.rewardId });
    for (const offset of [-1, 0, 1]) {
      fixture.setNow(expiresAt + offset);
      expect((await fixture.service.recover()).examined).toBe(offset === 0 ? 1 : 0);
      expect((await fixture.service.retry({ rewardId: first.rewardId }))?.status).toBe("blocked");
      expect((await fixture.service.getMine({ actor: fixture.actor, rewardId: first.rewardId }))?.displayState)
        .toBe(offset < 0 ? "credited" : "expired");
      expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0].available).toBe(6);
      expect(await assertIssuedReward({ fixture, rewardId: first.rewardId })).toEqual(original);
    }
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toHaveLength(3);
    await fixture.service.retry({ rewardId: second.rewardId });
    await fixture.service.retry({ rewardId: third.rewardId });
    expect((await fixture.service.recover()).examined).toBe(0);
    const assets = [];
    for (const reward of [first, second, third]) {
      assets.push(await assertIssuedReward({ fixture, rewardId: reward.rewardId }));
    }
    expect(new Set(assets.map((asset) => asset.grantId)).size).toBe(3);
    expect(new Set(assets.map((asset) => asset.bucketId)).size).toBe(3);
  });

  test("interrupted cancellation remains durable and recovery finishes original-source closure", async () => {
    const fixture = await rewardFixture({ loseFirstRevokeResponse: true });
    const id = fixture.rewards[0].rewardId;
    await expect(fixture.service.cancel({ rewardId: id })).rejects.toThrow("lost_revoke_response");
    const canceled = await fixture.db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, id)).get();
    expect(canceled).toMatchObject({ status: "canceled", lastError: "cancellation_pending" });
    fixture.setNow(START + 60_001);
    expect((await fixture.service.recover()).canceled).toBe(1);
    await fixture.service.fulfill({ rewardId: id });
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toEqual([]);
  });

  test("history cursors retain beneficiary scope and progress reads only persisted occurrences", async () => {
    const fixture = await rewardFixture({ occurrences: 3 });
    const first = await fixture.service.listMine({ actor: fixture.actor, page: { limit: 2 } });
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).not.toBeNull();
    const second = await fixture.service.listMine({ actor: fixture.actor, page: { limit: 2, cursor: first.nextCursor! } });
    expect(second.items).toHaveLength(1);
    expect(new Set([...first.items, ...second.items].map((item) => item.occurrence)).size).toBe(3);
    await expect(fixture.service.listMine({ actor: { ...fixture.actor, userId: "another-user" }, page: { cursor: first.nextCursor! } })).rejects.toThrow("promotion_invalid_cursor");
    const persisted = await fixture.db.select().from(promotionRewardTable).where(and(eq(promotionRewardTable.claimId, fixture.claimId), eq(promotionRewardTable.workspaceId, fixture.target.workspaceId)));
    expect(persisted).toHaveLength(3);
  });

  test("partial refund before dispatch durably holds the original source through retry", async () => {
    const fixture = await rewardFixture();
    const id = fixture.rewards[0].rewardId;
    const result = await fixture.service.reverse({ rewardId: id, originalQuantity: 3, cumulativeRevokeQuantity: 1,
      evidenceId: "refund-fact", requestKey: "refund-review" });
    expect(result.status).toBe("review");
    expect(result.reward?.status).toBe("blocked");
    fixture.setNow(START + DAY);
    expect((await fixture.service.retry({ rewardId: id }))?.status).toBe("blocked");
    await fixture.service.recover();
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toEqual([]);
    const holdKey = promotionSourceRequestKey({ rewardId: id, phase: "hold" });
    const hold = await fixture.db.select().from(billingCommerceRequestTable).where(and(eq(billingCommerceRequestTable.scopeKey, PROMOTION_SOURCE_SCOPE_KEY), eq(billingCommerceRequestTable.requestKey, holdKey))).get();
    expect(hold).toMatchObject({ workspaceId: fixture.target.workspaceId });
    expect(JSON.parse(hold!.parameters)).toEqual({ source: { kind: "promotion", rewardId: id }, target: fixture.target });
  });

  test("an admitted source_hold_pending closes issuance before a future occurrence is due", async () => {
    const fixture = await rewardFixture();
    const id = fixture.rewards[0].rewardId;
    await fixture.db.update(promotionRewardTable).set({ status: "blocked", lastError: "source_hold_pending",
      startsAt: START + DAY, nextAttemptAt: START }).where(eq(promotionRewardTable.rewardId, id));
    await fixture.service.recover();
    const holdKey = promotionSourceRequestKey({ rewardId: id, phase: "hold" });
    const hold = await fixture.db.select().from(billingCommerceRequestTable).where(and(eq(billingCommerceRequestTable.scopeKey, PROMOTION_SOURCE_SCOPE_KEY), eq(billingCommerceRequestTable.requestKey, holdKey))).get();
    expect(hold).toMatchObject({ workspaceId: fixture.target.workspaceId });
    const held = await fixture.db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, id)).get();
    expect(held).toMatchObject({ rewardId: id, workspaceId: fixture.target.workspaceId, status: "blocked",
      lastError: "source_held", attemptCount: 0, fulfillmentIds: [] });
    fixture.setNow(START + 2 * DAY);
    expect((await fixture.service.retry({ rewardId: id }))?.status).toBe("blocked");
    await fixture.service.recover();
    expect(await fixture.db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, id)).get()).toEqual(held);
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toEqual([]);
    expect(await fixture.db.select().from(billingGrantTable).where(and(eq(billingGrantTable.sourceKind, "promotion"),
      eq(billingGrantTable.sourceId, id), eq(billingGrantTable.workspaceId, fixture.target.workspaceId)))).toEqual([]);
    expect(await fixture.db.select().from(billingFulfillmentTable).where(and(eq(billingFulfillmentTable.sourceKind, "promotion"),
      eq(billingFulfillmentTable.sourceId, id), eq(billingFulfillmentTable.workspaceId, fixture.target.workspaceId)))).toEqual([]);
  });

  test("recipient suspension pauses each occurrence without changing the original promise", async () => {
    const fixture = await rewardFixture();
    const id = fixture.rewards[0].rewardId;
    await fixture.db.update(userTable).set({ bannedAt: new Date(START) }).where(eq(userTable.id, fixture.actor.userId));
    expect((await fixture.service.fulfill({ rewardId: id }))?.status).toBe("pending");
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items).toEqual([]);
    await fixture.db.update(userTable).set({ bannedAt: null }).where(eq(userTable.id, fixture.actor.userId));
    fixture.setNow(START + 60_001);
    expect((await fixture.service.recover()).succeeded).toBe(1);
    expect((await fixture.ledger.listGrants({ target: fixture.target })).items[0]).toMatchObject({ startsAt: START, expiresAt: START + 2 * DAY });
  });

  test("full cancellation stays final when an earlier partial refund arrives later", async () => {
    const fixture = await rewardFixture();
    const id = fixture.rewards[0].rewardId;
    await fixture.service.fulfill({ rewardId: id });
    const original = await assertIssuedReward({ fixture, rewardId: id });
    const command = { rewardId: id, originalQuantity: 3, evidenceId: "refund-fact" };
    expect((await fixture.service.reverse({ ...command, cumulativeRevokeQuantity: 1, requestKey: "partial" })).status).toBe("succeeded");
    expect((await fixture.service.reverse({ ...command, cumulativeRevokeQuantity: 3, requestKey: "full" })).status).toBe("succeeded");
    expect((await fixture.service.reverse({ ...command, cumulativeRevokeQuantity: 2, requestKey: "stale-partial" })).status).toBe("succeeded");
    const bucket = (await fixture.ledger.listBuckets({ target: fixture.target })).items[0];
    expect(bucket).toMatchObject({ available: 0, reversed: 3, revoked: true });
    expect(await assertIssuedReward({ fixture, rewardId: id })).toEqual(original);
  });
});

async function assertIssuedReward({ fixture, rewardId, responseLost = false }: {
  fixture: Awaited<ReturnType<typeof rewardFixture>>; rewardId: string; responseLost?: boolean;
}) {
  const receiptKeys = (["owner", "grant"] as const).map((phase) => promotionSourceRequestKey({ rewardId, phase }));
  const [claim, reward, fulfillments, grants, receipts] = await Promise.all([
    fixture.db.select().from(promotionClaimTable).where(eq(promotionClaimTable.claimId, fixture.claimId)).get(),
    fixture.db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, rewardId)).get(),
    fixture.db.select().from(billingFulfillmentTable).where(and(eq(billingFulfillmentTable.sourceKind, "promotion"), eq(billingFulfillmentTable.sourceId, rewardId))),
    fixture.db.select().from(billingGrantTable).where(and(eq(billingGrantTable.sourceKind, "promotion"), eq(billingGrantTable.sourceId, rewardId))),
    fixture.db.select().from(billingCommerceRequestTable).where(and(eq(billingCommerceRequestTable.scopeKey, PROMOTION_SOURCE_SCOPE_KEY), inArray(billingCommerceRequestTable.requestKey, receiptKeys))),
  ]);
  expect(claim).toMatchObject({ targetUserId: fixture.actor.userId, workspaceId: fixture.target.workspaceId });
  expect(reward).toMatchObject({ claimId: claim!.claimId, targetUserId: claim!.targetUserId, workspaceId: claim!.workspaceId,
    packageId: PACKAGE.id, packageRevision: PACKAGE.revision, quantity: fixture.quantity });
  expect(fulfillments).toHaveLength(1);
  expect(grants).toHaveLength(1);
  expect(receipts).toHaveLength(2);
  const fulfillment = fulfillments[0];
  const grant = grants[0];
  expect(reward!.fulfillmentIds).toEqual(responseLost ? [] : [fulfillment.id]);
  if (responseLost) {
    expect(reward).toMatchObject({ status: "pending", lastError: "storage_unavailable", attemptCount: 1 });
  }
  expect(fulfillment).toMatchObject({ workspaceId: reward!.workspaceId, grantId: grant.grantId, packageId: reward!.packageId,
    packageRevision: reward!.packageRevision, effectId: "gift-credit", dueAt: reward!.startsAt, expiresAt: reward!.startsAt + 2 * DAY });
  expect(fulfillment.effectSnapshot).toMatchObject({ key: fulfillment.effectKey, sourceKind: "promotion", sourceId: rewardId,
    target: fixture.target, packageRef: PACKAGE, quantity: reward!.quantity, startsAt: reward!.startsAt,
    expiresAt: reward!.startsAt + 2 * DAY, actorId: "system:promotion" });
  expect(grant).toMatchObject({ workspaceId: reward!.workspaceId, sourceKey: fulfillment.effectKey, effectId: fulfillment.effectId,
    packageId: reward!.packageId, packageRevision: reward!.packageRevision, definitionId: WALLET.id, definitionRevision: WALLET.revision,
    amount: reward!.quantity, startsAt: fulfillment.dueAt, expiresAt: fulfillment.expiresAt });
  const owner = receipts.find((receipt) => receipt.requestKey === receiptKeys[0]);
  const recipe = receipts.find((receipt) => receipt.requestKey === receiptKeys[1]);
  expect(JSON.parse(owner!.parameters)).toEqual(fixture.target);
  expect(JSON.parse(recipe!.parameters)).toMatchObject({ input: { source: { kind: "promotion", rewardId }, target: fixture.target,
    packageRef: PACKAGE, quantity: reward!.quantity, startsAt: reward!.startsAt, expiresAt: reward!.expiresAt }, effects: [fulfillment.effectSnapshot] });
  const [source, bucket] = await Promise.all([
    fixture.db.select().from(billingSourceTable).where(eq(billingSourceTable.sourceRecordId, grant.sourceRecordId)).get(),
    fixture.db.select().from(billingBucketTable).where(eq(billingBucketTable.grantId, grant.grantId)).get(),
  ]);
  expect(source).toMatchObject({ workspaceId: grant.workspaceId, sourceKind: "promotion", sourceId: rewardId, sourceKey: fulfillment.effectKey });
  expect(bucket).toMatchObject({ workspaceId: grant.workspaceId, grantId: grant.grantId, definitionId: grant.definitionId,
    definitionRevision: grant.definitionRevision, startsAt: grant.startsAt, expiresAt: grant.expiresAt });
  const entries = await fixture.db.select().from(billingLedgerTable).where(eq(billingLedgerTable.bucketId, bucket!.bucketId));
  expect(entries.length).toBeGreaterThan(0);
  for (const field of BUCKET_COMPONENTS) {
    const delta = `${field}Delta` as const;
    expect(bucket![field]).toBe(entries.reduce((sum, entry) => sum + entry[delta], 0));
  }
  expect(BUCKET_COMPONENTS.reduce((sum, field) => sum + bucket![field], 0)).toBe(grant.amount);
  const events = await fixture.db.select().from(billingEventTable).where(inArray(billingEventTable.eventId, entries.map((entry) => entry.eventId)));
  expect(events).toHaveLength(new Set(entries.map((entry) => entry.eventId)).size);
  expect(events.find((event) => event.type === "credits.granted")).toMatchObject({ workspaceId: grant.workspaceId,
    grantId: grant.grantId, sourceId: rewardId, sourceKey: fulfillment.effectKey, fulfillmentId: fulfillment.id,
    actorKind: "system", actorId: "system:promotion", correlationId: fulfillment.id, packageId: grant.packageId, packageRevision: grant.packageRevision });
  return { fulfillmentId: fulfillment.id, grantId: grant.grantId, sourceRecordId: grant.sourceRecordId, bucketId: bucket!.bucketId };
}

async function rewardFixture({ occurrences = 1, quantity = 3, loseFirstGrantResponse = false, loseFirstRevokeResponse = false, onGrantResult }: {
  occurrences?: number; quantity?: number; loseFirstGrantResponse?: boolean; loseFirstRevokeResponse?: boolean;
  onGrantResult?: (input: { input: GrantFromSourceInput; result: GrantResult }) => Promise<void>;
} = {}) {
  const db = drizzle(env.D1_DB.withSession("first-primary"));
  const identity = crypto.randomUUID();
  const user = await db.insert(userTable).values({ email: `${identity}@example.com`, emailVerified: true, emailVerifiedAt: new Date(START) }).returning().get();
  const workspace = await db.insert(teamTable).values({ name: "Promotion reward fixture", slug: identity, personalOwnerId: user.id }).returning().get();
  const actor: PromotionActor = { userId: user.id, personalWorkspaceId: workspace.id, verified: true, suspended: false };
  const target = { workspaceId: actor.personalWorkspaceId };
  let timestamp = START;
  const reward = { packageRef: PACKAGE, quantity, budgetUnits: quantity, delaySeconds: 0 };
  const schedule = { interval: "day", every: 1, occurrences } as const;
  const terms: CampaignTerms = { name: "Fixture campaign", startsAt: START - DAY, endsAt: START + DAY,
    limits: { campaignClaims: 10, userClaims: 1, userPeriodClaims: 1, budgetUnits: Math.max(100, occurrences * quantity) },
    rules: [{ key: "gift", kind: "onboarding", reward, schedule, conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: true }] };
  const campaign = await db.insert(promotionCampaignTable).values({ state: "active", draft: terms, draftVersion: 1, activeRevision: 1, createdAt: START, updatedAt: START }).returning().get();
  const claim = await db.insert(promotionClaimTable).values({ campaignId: campaign.campaignId, campaignRevision: 1, ruleKey: "gift",
    actorUserId: actor.userId, targetUserId: actor.userId, workspaceId: target.workspaceId, sourceKind: "verification", sourceId: identity,
    periodKey: "once", admissionKey: identity, requestKey: identity, parameters: "{}", budgetUnits: occurrences * quantity, createdAt: START }).returning().get();
  const planned = planRewardOccurrences({ claimId: claim.claimId, reward, schedule, anchor: START });
  // Separate statements stay below D1's bind limit; one batch keeps the full promise atomic.
  const [firstWrite, ...otherWrites] = planned.map((item) => db.insert(promotionRewardTable).values({ claimId: claim.claimId,
    campaignId: campaign.campaignId, campaignRevision: 1, ruleKey: "gift", sourceKind: "verification" as const, sourceId: identity,
    targetUserId: actor.userId, workspaceId: target.workspaceId, packageId: PACKAGE.id, packageRevision: PACKAGE.revision,
    quantity: item.quantity, budgetUnits: item.budgetUnits, startsAt: item.startsAt, expiresAt: item.expiresAt, occurrence: item.occurrence,
    status: "pending" as const, fulfillmentIds: [], attemptCount: 0, nextAttemptAt: item.startsAt, createdAt: START, updatedAt: START }).returning());
  if (!firstWrite) {
    throw new Error("reward_fixture_requires_occurrences");
  }
  const rewards = (await db.batch([firstWrite, ...otherWrites])).flat();
  const document: CatalogDocument = { schemaVersion: 1, entitlements: [], wallets: [{ ...WALLET, kind: "credit_wallet", name: "Credits", scope: { kind: "workspace" },
    unit: { id: "credit", maximum: 1_000_000 }, consumption: "earliest_expiry_first" }],
    packages: [{ ...PACKAGE, kind: "package", name: "Gift", effects: [{ id: "gift-credit", kind: "credit_grant", wallet: WALLET, amount: 1,
      eligibility: "explicit_grant", schedule: { kind: "payment_once" }, expiry: { kind: "after_days", days: 2 } }] }], products: [], meters: [], sales: [] };
  const runtime = () => createTestBillingRuntime({ database: env.D1_DB, registry: createCatalogRegistry(document), now: timestamp });
  const billing: PromotionRewardBilling = {
    hold: (input) => holdFromSource({ ...input, runtime: createTestBillingRuntime(runtime()) }),
    reverse: (input) => reverseFromSource({ ...input, runtime: createTestBillingRuntime(runtime()) }),
    async grant(input) {
      const result = await grantFromSource({ ...input, runtime: createTestBillingRuntime(runtime()) });
      await onGrantResult?.({ input, result });
      if (loseFirstGrantResponse) {
        loseFirstGrantResponse = false;
        throw new Error("lost_grant_response");
      }
      return result;
    },
    async revoke(input) {
      const result = await revokeFromSource({ ...input, runtime: createTestBillingRuntime(runtime()) });
      if (loseFirstRevokeResponse) {
        loseFirstRevokeResponse = false;
        throw new Error("lost_revoke_response");
      }
      return result;
    },
  };
  const createWorker = () => createApplicationPromotionRewards({ database: env.D1_DB, now: () => timestamp, billing });
  const service = createWorker();
  for (const reward of rewards) {
    closeFixtureRewards.push(() => service.cancel({ rewardId: reward.rewardId }));
  }
  return { db, service, createWorker, rewards, actor, target, quantity, claimId: claim.claimId,
    ledger: createBillingLedger({ repo: createBillingLedgerRepo({ db: drizzle(env.D1_DB.withSession("first-primary")) }), now: () => timestamp }),
    loseNextGrantResponse() {
      loseFirstGrantResponse = true;
    },
    setNow(value: number) {
      timestamp = value;
    } };
}
