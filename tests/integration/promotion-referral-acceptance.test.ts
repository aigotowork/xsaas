/** @aiPurpose Accept the financial CAS/closure transaction and late-funding boundary against real D1. */
import { env } from "cloudflare:workers";
import { and, eq } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";
import { billingBucketTable, billingCommerceRequestTable, billingGrantTable, billingLedgerTable, billingSourceTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import type { ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import { createReferralAcceptanceFixture, observeReferralAcceptanceBatches } from "@xsaas/app/tests/fixtures/referral-acceptance.ts";

const NOW = Date.UTC(2028, 0, 31);
const DAY = 86_400_000;
const closeRewards: Array<() => Promise<unknown>> = [];
afterEach(async () => {
  for (const close of closeRewards.splice(0)) {
    await close();
  }
});

describe("accepted referral decision and original source closure D1", () => {
  test("two different same-version decisions leave only the winning closure and a conflicting original recipe rolls back the receipt", async () => {
    const fixture = await nativeFixture();
    const review = reviewReceipt(fixture.receipt);
    const eligible = { ...fixture.receipt, version: 2, updatedAt: NOW + 1 };
    const results = await Promise.all([
      fixture.store.saveReceipt({ receipt: review, expectedVersion: 1 }),
      fixture.store.saveReceipt({ receipt: eligible, expectedVersion: 1 }),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const winner = (await fixture.store.getReceipt({ identity: review.identity }))!;
    expect(winner).toEqual(results[0] ? review : eligible);
    const hold = await sourceReceipt({ fixture, phase: "hold" });
    expect(Boolean(hold)).toBe(results[0]);
    expect((await fixture.row())?.status).toBe(results[0] ? "blocked" : "pending");

    const conflicted = await nativeFixture();
    await conflicted.db.insert(billingCommerceRequestTable).values({ scopeKey: PROMOTION_SOURCE_SCOPE_KEY,
      workspaceId: conflicted.target.workspaceId, resourceKind: null, resourceId: null,
      requestKey: promotionSourceRequestKey({ rewardId: conflicted.rewardId, phase: "grant" }), parameters: "{}", createdAt: NOW });
    await expect(conflicted.store.saveReceipt({ receipt: reviewReceipt(conflicted.receipt), expectedVersion: 1 })).rejects.toThrow();
    expect(await conflicted.store.getReceipt({ identity: conflicted.receipt.identity })).toEqual(conflicted.receipt);
    expect(await sourceReceipt({ fixture: conflicted, phase: "hold" })).toBeUndefined();
    expect(await conflicted.row()).toMatchObject({ status: "pending", attemptCount: 0 });
  });

  test("accepted review closes the unlinked source after A preflight and blocks its actual funding batch", async () => {
    const arrived = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    let pause = true;
    const database = observeReferralAcceptanceBatches({ database: env.D1_DB,
      async beforeFunding() {
        if (pause) {
          pause = false;
          arrived.resolve();
          await resume.promise;
        }
      },
    });
    const fixture = await nativeFixture(database);
    const first = fixture.rewards.fulfill({ rewardId: fixture.rewardId });
    try {
      await Promise.race([arrived.promise, first.then(() => { throw new Error("funding_pause_not_reached"); })]);
      expect(await fixture.row()).toMatchObject({ status: "processing", attemptCount: 1, fulfillmentIds: [] });
      expect(await fixture.store.saveReceipt({ receipt: reviewReceipt(fixture.receipt), expectedVersion: 1 })).toBe(true);
      const stopped = await fixture.row();
      expect(stopped).toMatchObject({ status: "blocked", lastError: "source_hold_pending", attemptCount: 1 });
      expect(await sourceReceipt({ fixture, phase: "owner" })).toBeDefined();
      const hold = await sourceReceipt({ fixture, phase: "hold" });
      expect(hold).toBeDefined();
      resume.resolve();
      await first;
      expect(await fixture.row()).toEqual(stopped);
      const [sources, grants, buckets, ledger] = await Promise.all([
        fixture.db.select().from(billingSourceTable).where(eq(billingSourceTable.workspaceId, fixture.target.workspaceId)),
        fixture.db.select().from(billingGrantTable).where(eq(billingGrantTable.workspaceId, fixture.target.workspaceId)),
        fixture.db.select().from(billingBucketTable).where(eq(billingBucketTable.workspaceId, fixture.target.workspaceId)),
        fixture.db.select().from(billingLedgerTable).where(eq(billingLedgerTable.workspaceId, fixture.target.workspaceId)),
      ]);
      expect({ sources, grants, buckets, ledger }).toEqual({ sources: [], grants: [], buckets: [], ledger: [] });
      await fixture.rewards.retry({ rewardId: fixture.rewardId });
      expect(await sourceReceipt({ fixture, phase: "hold" })).toEqual(hold);
      expect(await fixture.row()).toMatchObject({ quantity: 3, budgetUnits: 3, startsAt: NOW, expiresAt: NOW + 2 * DAY });
    } finally {
      resume.resolve();
      await first;
    }
  });

  test("a funded original source stays permanently held after accepted incomplete_history review and later eligible CAS", async () => {
    const fixture = await nativeFixture();
    expect(await fixture.rewards.fulfill({ rewardId: fixture.rewardId })).toMatchObject({ status: "succeeded", displayState: "credited" });
    const funded = await fundedAssets(fixture);
    expect(funded.sources).toHaveLength(1);
    expect(funded.grants).toHaveLength(1);
    expect(funded.buckets).toHaveLength(1);
    expect(funded.ledger).toHaveLength(1);
    expect(funded.buckets[0]).toMatchObject({ available: 6, reversed: 0, held: 0, consumed: 0 });
    const original = await fixture.row();
    const review: ReferralPaymentReceipt = { ...reviewReceipt(fixture.receipt), decision: { status: "review", code: "incomplete_history" } };
    expect(await fixture.store.saveReceipt({ receipt: review, expectedVersion: 1 })).toBe(true);
    const hold = await sourceReceipt({ fixture, phase: "hold" });
    expect(hold).toBeDefined();
    expect(await fixture.row()).toMatchObject({ status: "blocked", lastError: "source_hold_pending" });
    await fixture.rewards.hold({ rewardId: fixture.rewardId });
    const corrected: ReferralPaymentReceipt = { ...fixture.receipt, version: 3, updatedAt: NOW + 2 };
    expect(await fixture.store.saveReceipt({ receipt: corrected, expectedVersion: 2 })).toBe(true);
    expect(await fixture.store.getReceipt({ identity: corrected.identity })).toEqual(corrected);
    await fixture.rewards.fulfill({ rewardId: fixture.rewardId });
    await fixture.rewards.retry({ rewardId: fixture.rewardId });
    expect(await sourceReceipt({ fixture, phase: "hold" })).toEqual(hold);
    expect(await fixture.row()).toMatchObject({ status: "blocked", lastError: "source_held", quantity: original!.quantity,
      budgetUnits: original!.budgetUnits, startsAt: original!.startsAt, expiresAt: original!.expiresAt });
    expect(await fundedAssets(fixture)).toEqual(funded);
  });
});

async function nativeFixture(database = env.D1_DB) {
  const fixture = await createReferralAcceptanceFixture({ database, now: () => NOW });
  closeRewards.push(() => fixture.rewards.cancel({ rewardId: fixture.rewardId }));
  return fixture;
}

function reviewReceipt(receipt: ReferralPaymentReceipt): ReferralPaymentReceipt {
  return { ...receipt, version: 2, updatedAt: NOW + 1, decision: { status: "review", code: "unknown_amount" } };
}

function sourceReceipt({ fixture, phase }: { fixture: Awaited<ReturnType<typeof nativeFixture>>; phase: "owner" | "hold" }) {
  return fixture.db.select().from(billingCommerceRequestTable).where(and(eq(billingCommerceRequestTable.scopeKey, PROMOTION_SOURCE_SCOPE_KEY),
    eq(billingCommerceRequestTable.requestKey, promotionSourceRequestKey({ rewardId: fixture.rewardId, phase })))).get();
}

async function fundedAssets(fixture: Awaited<ReturnType<typeof nativeFixture>>) {
  const [sources, grants, buckets, ledger] = await Promise.all([
    fixture.db.select().from(billingSourceTable).where(eq(billingSourceTable.workspaceId, fixture.target.workspaceId)),
    fixture.db.select().from(billingGrantTable).where(eq(billingGrantTable.workspaceId, fixture.target.workspaceId)),
    fixture.db.select().from(billingBucketTable).where(eq(billingBucketTable.workspaceId, fixture.target.workspaceId)),
    fixture.db.select().from(billingLedgerTable).where(eq(billingLedgerTable.workspaceId, fixture.target.workspaceId)),
  ]);
  return { sources, grants, buckets, ledger };
}
