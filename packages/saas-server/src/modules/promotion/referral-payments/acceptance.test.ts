/** @aiPurpose Exercise atomic financial acceptance and original-source closure with native Core, Reward and Billing SQL. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { eq } from "drizzle-orm";
import { promotionCampaignTable, promotionCampaignRevisionTable, promotionClaimTable, promotionRewardTable, promotionEnrollmentTable, promotionCodeTable, promotionCodeBatchTable, promotionCheckoutAdmissionTable, promotionReferralPaymentTable, promotionReferralPaymentScopeTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { billingBalanceTable, billingOperationTable, billingAllocationTable, billingBucketTable, billingCommerceRequestTable, billingEventTable, billingFulfillmentAttemptTable, billingFulfillmentTable, billingGrantTable, billingLedgerTable, billingReceiptTable, billingSourceTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { userTable, teamTable } from "@xsaas/app/db/schema.ts";
import { PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey, canonical } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import type { ReferralPaymentReceipt } from "./contracts";
import { referralPaymentIssuanceStatements } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createSqliteD1 } from "@xsaas/app/tests/fixtures/sqlite-d1.ts";
import { createReferralAcceptanceFixture, observeReferralAcceptanceBatches } from "@xsaas/app/tests/fixtures/referral-acceptance.ts";

vi.mock("server-only", () => ({}));
const NOW = Date.UTC(2028, 0, 31);
const DAY = 86_400_000;
const WALLET = { id: "acceptance-wallet", revision: 1 };
let fixture: Awaited<ReturnType<typeof createFixture>>;
afterEach(() => fixture.sqlite.close());

describe("financial acceptance and permanent original-source issuance", () => {
  test("the combined source selection stays within D1's per-statement bind ceiling", async () => {
    fixture = await createFixture();
    const statements = referralPaymentIssuanceStatements({ db: fixture.db, receipt: proposal({ status: "review" }) });
    expect(statements).toHaveLength(3);
    for (const statement of statements) {
      expect(statement.values!.length).toBeLessThanOrEqual(100);
    }
  });

  test("review atomically closes an unlinked original Reward before any Billing source exists", async () => {
    fixture = await createFixture();
    expect(await fixture.store.findAward({ identity: fixture.receipt.identity })).toEqual({ rewardId: fixture.rewardId });
    const review = proposal({ status: "review" });
    expect(await fixture.store.saveReceipt({ receipt: review, expectedVersion: 1 })).toBe(true);
    expect(await sourceReceipt("owner")).toMatchObject({ parameters: canonical(fixture.target) });
    expect(await sourceReceipt("hold")).toMatchObject({ parameters: canonical({ source: fixture.source, target: fixture.target }) });
    expect(await fixture.row()).toMatchObject({ status: "blocked", lastError: "source_hold_pending", attemptCount: 0 });
    await fixture.rewards.fulfill({ rewardId: fixture.rewardId });
    expect((await facts()).grants).toEqual([]);
    fixture.setNow(NOW + 1);
    await fixture.rewards.recover();
    expect(await fixture.row()).toMatchObject({ status: "blocked", lastError: "source_held" });
  });

  test.each(["eligible", "review"] as const)("actual %s winner cannot be overridden by a different same-version loser", async (winner) => {
    fixture = await createFixture();
    const selected = proposal({ status: winner });
    const rejected = proposal({ status: winner === "review" ? "eligible" : "review" });
    expect(await fixture.store.saveReceipt({ receipt: selected, expectedVersion: 1 })).toBe(true);
    const snapshot = await facts();
    const reward = await fixture.row();
    expect(await fixture.store.saveReceipt({ receipt: rejected, expectedVersion: 1 })).toBe(false);
    expect(await fixture.store.getReceipt({ identity: selected.identity })).toEqual(selected);
    expect(await fixture.row()).toEqual(reward);
    expect(await facts()).toEqual(snapshot);
    expect(Boolean(await sourceReceipt("hold"))).toBe(winner === "review");
  });

  test.each(["owner", "hold", "grant"] as const)("conflicting original %s rolls back acceptance and source writes", async (phase) => {
    fixture = await createFixture();
    await fixture.db.insert(billingCommerceRequestTable).values({ scopeKey: PROMOTION_SOURCE_SCOPE_KEY,
      workspaceId: fixture.target.workspaceId, resourceKind: null, resourceId: null,
      requestKey: promotionSourceRequestKey({ rewardId: fixture.rewardId, phase }), parameters: "{}", createdAt: NOW });
    const original = await facts();
    await expect(fixture.store.saveReceipt({ receipt: proposal({ status: "review" }), expectedVersion: 1 })).rejects.toThrow();
    expect(await fixture.store.getReceipt({ identity: fixture.receipt.identity })).toEqual(fixture.receipt);
    expect(await fixture.row()).toMatchObject({ status: "pending", lastError: null });
    expect(await facts()).toEqual(original);
  });

  test.each(["target", "quantity", "expiry", "missing_reward", "wrong_link"] as const)("invalid original %s cannot silently skip closure", async (field) => {
    fixture = await createFixture();
    const review = proposal({ status: "review" });
    if (field === "wrong_link") {
      review.rewardId = "unrelated";
    } else if (field === "missing_reward") {
      await fixture.db.delete(promotionRewardTable).where(eq(promotionRewardTable.rewardId, fixture.rewardId));
    } else {
      await fixture.db.update(promotionRewardTable).set(field === "target" ? { workspaceId: "unrelated" }
        : field === "quantity" ? { quantity: 4 } : { expiresAt: NOW + DAY }).where(eq(promotionRewardTable.rewardId, fixture.rewardId));
    }
    await expect(fixture.store.saveReceipt({ receipt: review, expectedVersion: 1 })).rejects.toThrow();
    expect(await fixture.store.getReceipt({ identity: review.identity })).toEqual(fixture.receipt);
    expect(await sourceReceipt("owner")).toBeUndefined();
    expect(await sourceReceipt("hold")).toBeUndefined();
  });

  test("accepted review blocks A after its ledger preflight and before the actual funding batch", async () => {
    fixture = await createFixture();
    const pause = fixture.pauseNextFunding();
    const first = fixture.rewards.fulfill({ rewardId: fixture.rewardId });
    try {
      await Promise.race([pause.arrived.promise, first.then(() => { throw new Error("funding_pause_not_reached"); })]);
      expect(await fixture.row()).toMatchObject({ status: "processing", attemptCount: 1 });
      expect((await facts()).grants).toEqual([]);
      expect(await fixture.store.saveReceipt({ receipt: proposal({ status: "review" }), expectedVersion: 1 })).toBe(true);
      const stopped = await fixture.row();
      pause.resume.resolve();
      await first;
      expect(await fixture.row()).toEqual(stopped);
      const assets = await facts();
      expect(assets.sources).toEqual([]);
      expect(assets.grants).toEqual([]);
      expect(assets.buckets).toEqual([]);
      expect(assets.ledger).toEqual([]);
      await fixture.rewards.retry({ rewardId: fixture.rewardId });
      expect((await facts()).grants).toEqual([]);
    } finally {
      pause.resume.resolve();
      await first;
    }
  });

  test("a lost acceptance response and later corrected review never remove the same permanent closure", async () => {
    fixture = await createFixture();
    const review = proposal({ status: "review" });
    fixture.loseNextAcceptanceResponse();
    await expect(fixture.store.saveReceipt({ receipt: review, expectedVersion: 1 })).rejects.toThrow("lost_acceptance_response");
    const stopped = await sourceReceipt("hold");
    expect(stopped).toBeDefined();
    expect(await fixture.store.saveReceipt({ receipt: review, expectedVersion: 1 })).toBe(false);
    expect(await fixture.store.saveReceipt({ receipt: { ...proposal({ status: "eligible" }), version: 3 }, expectedVersion: 2 })).toBe(true);
    expect(await sourceReceipt("hold")).toEqual(stopped);
    await fixture.rewards.recover();
    await fixture.rewards.retry({ rewardId: fixture.rewardId });
    expect((await facts()).grants).toEqual([]);
    expect(await sourceReceipt("hold")).toEqual(stopped);
  });

  test("funding before acceptance preserves original assets and only reverses the original cumulative quantity", async () => {
    fixture = await createFixture();
    await fixture.rewards.fulfill({ rewardId: fixture.rewardId });
    const funded = await facts();
    expect(funded.grants).toHaveLength(1);
    expect(funded.sources[0]).toMatchObject({ sourceKind: "promotion", sourceId: fixture.rewardId, workspaceId: fixture.target.workspaceId });
    expect(funded.fulfillments[0]).toMatchObject({ sourceKind: "promotion", sourceId: fixture.rewardId, grantId: funded.grants[0].grantId });
    expect(funded.events.find((event) => event.type === "credits.granted")).toMatchObject({ sourceId: fixture.rewardId,
      grantId: funded.grants[0].grantId, fulfillmentId: funded.fulfillments[0].id, actorKind: "system", actorId: "system:promotion" });
    expect(funded.buckets[0]).toMatchObject({ available: 6, held: 0, consumed: 0, expired: 0, reversed: 0 });
    const partial = proposal({ status: "eligible", revoke: 1 });
    expect(await fixture.store.saveReceipt({ receipt: partial, expectedVersion: 1 })).toBe(true);
    expect(await sourceReceipt("hold")).toBeDefined();
    expect(await fixture.row()).toMatchObject({ status: "succeeded" });
    expect(await facts()).toMatchObject({ grants: funded.grants, buckets: funded.buckets, ledger: funded.ledger });
    fixture.setNow(NOW + 1);
    expect((await fixture.rewards.reverse({ rewardId: fixture.rewardId, originalQuantity: 3, cumulativeRevokeQuantity: 1,
      evidenceId: "partial", requestKey: "partial" })).status).toBe("succeeded");
    expect((await facts()).buckets[0]).toMatchObject({ grantId: funded.grants[0].grantId, available: 4, reversed: 2 });
    const full = { ...proposal({ status: "eligible", revoke: 3 }), version: 3 };
    expect(await fixture.store.saveReceipt({ receipt: full, expectedVersion: 2 })).toBe(true);
    expect(await sourceReceipt("revoke")).toBeDefined();
    expect(await fixture.row()).toMatchObject({ status: "canceled", lastError: "cancellation_pending" });
    await fixture.rewards.recover();
    const closed = await facts();
    expect(closed.grants[0]).toMatchObject({ grantId: funded.grants[0].grantId, amount: 6, startsAt: NOW, expiresAt: NOW + 2 * DAY });
    expect(closed.buckets[0]).toMatchObject({ available: 0, held: 0, consumed: 0, expired: 0, reversed: 6 });
    const canceled = await fixture.row();
    expect(await fixture.store.saveReceipt({ receipt: { ...proposal({ status: "review" }), version: 4 }, expectedVersion: 3 })).toBe(true);
    expect(await fixture.row()).toEqual(canceled);
    assertConservation(closed);
  });

  test("same-version same-decision replay preserves existing owner and closure records", async () => {
    fixture = await createFixture();
    const review = proposal({ status: "review" });
    expect(await fixture.store.saveReceipt({ receipt: review, expectedVersion: 1 })).toBe(true);
    const snapshot = await facts();
    const stopped = await fixture.row();
    expect(await fixture.store.saveReceipt({ receipt: { ...review, version: 3 }, expectedVersion: 2 })).toBe(true);
    expect(await facts()).toEqual(snapshot);
    expect(await fixture.row()).toEqual(stopped);
  });

  test("review without a Claim rejects stale admission but permits first admission after sufficient evidence", async () => {
    fixture = await createFixture({ admit: false });
    expect(await fixture.store.saveReceipt({ receipt: proposal({ status: "review" }), expectedVersion: 1 })).toBe(true);
    expect(await fixture.claims.claimFromFact(fixture.input)).toMatchObject({ ok: false, error: { code: "revision_conflict" } });
    expect((await facts()).receipts).toEqual([]);
    const corrected = { ...proposal({ status: "eligible" }), version: 3 };
    expect(await fixture.store.saveReceipt({ receipt: corrected, expectedVersion: 2 })).toBe(true);
    const admitted = await fixture.claims.claimFromFact({ ...fixture.input,
      factAuthorization: { ...fixture.input.factAuthorization, receiptVersion: 3 } });
    expect(admitted).toMatchObject({ ok: true, value: { rewards: [{ status: "pending", quantity: 3 }] } });
    expect(await fixture.db.select().from(promotionClaimTable)).toHaveLength(1);
  });

  test("a later initial partial admission is held without issuing gross or net replacement credit", async () => {
    fixture = await createFixture({ admit: false });
    expect(await fixture.store.saveReceipt({ receipt: proposal({ status: "eligible", revoke: 1 }), expectedVersion: 1 })).toBe(true);
    const admitted = await fixture.claims.claimFromFact({ ...fixture.input,
      factAuthorization: { ...fixture.input.factAuthorization, receiptVersion: 2 } });
    expect(admitted).toMatchObject({ ok: true, value: { rewards: [{ status: "blocked", quantity: 3 }] } });
    expect(await fixture.db.select().from(promotionRewardTable)).toMatchObject([{ lastError: "source_hold_pending" }]);
    await fixture.rewards.recover();
    expect((await facts()).grants).toEqual([]);
  });

  test("partial acceptance before first funding retains the original budget and incomplete-source review", async () => {
    fixture = await createFixture();
    const claim = await fixture.db.select().from(promotionClaimTable);
    expect(await fixture.store.saveReceipt({ receipt: proposal({ status: "eligible", revoke: 1 }), expectedVersion: 1 })).toBe(true);
    expect(await sourceReceipt("hold")).toBeDefined();
    fixture.setNow(NOW + 1);
    expect((await fixture.rewards.reverse({ rewardId: fixture.rewardId, originalQuantity: 3, cumulativeRevokeQuantity: 1,
      requestKey: "partial-before-funding", evidenceId: "refund" })).status).toBe("review");
    await fixture.rewards.retry({ rewardId: fixture.rewardId });
    expect(await fixture.db.select().from(promotionClaimTable)).toEqual(claim);
    expect(await fixture.row()).toMatchObject({ status: "blocked", quantity: 3, budgetUnits: 3, startsAt: NOW, expiresAt: NOW + 2 * DAY });
    expect((await facts()).grants).toEqual([]);
  });

  test("initial unknown review does not pin provider scope before the first award", async () => {
    fixture = await createFixture({ admit: false });
    const unknown = { ...fixture.receipt, identity: "new-review", originalAward: null, admissionAttempted: false,
      enrollment: { ...fixture.receipt.enrollment, enrollmentId: "new-review" }, decision: { status: "review", code: "unknown_amount" } } as const;
    expect(await fixture.store.saveReceipt({ receipt: unknown, expectedVersion: null })).toBe(true);
    expect(await fixture.store.getProviderScope({ enrollmentId: "new-review" })).toBeNull();
    expect((await facts()).receipts).toEqual([]);
  });

  test("issued consumption and reservations remain review deficits without debiting a sibling source", async () => {
    fixture = await createFixture();
    await fixture.rewards.fulfill({ rewardId: fixture.rewardId });
    const funded = await facts();
    const charge = { kind: "credit" as const, definition: WALLET, unit: "credit", amount: 1 };
    const command = { target: fixture.target, actor: { kind: "system" as const, id: "fixture:usage" }, reason: "fixture_usage",
      correlationId: "original-usage", businessOperation: "fixture_usage", meter: { id: "fixture-meter", revision: 1 }, upperBound: 1 };
    expect(await fixture.ledger.consume({ ...command, requestKey: "consume", charges: [charge] })).toMatchObject({ ok: true });
    const held = await fixture.ledger.reserve({ ...command, requestKey: "reserve", charges: [{ ...charge, amount: 2 }], upperBound: 2 });
    if (!held.ok) {
      throw new Error(`fixture_reserve_${held.code}`);
    }
    const siblingId = await fixture.addSibling();
    const before = await facts();
    const siblingGrant = before.grants.find((grant) => grant.sourceId === siblingId)!;
    const siblingBucket = before.buckets.find((bucket) => bucket.grantId === siblingGrant.grantId)!;
    const siblingLedger = before.ledger.filter((entry) => entry.bucketId === siblingBucket.bucketId);
    expect(await fixture.store.saveReceipt({ receipt: proposal({ status: "eligible", revoke: 2 }), expectedVersion: 1 })).toBe(true);
    fixture.setNow(NOW + 1);
    const reverse = { rewardId: fixture.rewardId, originalQuantity: 3, cumulativeRevokeQuantity: 2, requestKey: "refund-2", evidenceId: "refund-2" };
    expect(await fixture.rewards.reverse(reverse)).toMatchObject({ status: "review",
      reversal: { cumulativeQuantity: 2, reversed: 3, unrecovered: 1, held: 2, consumed: 1 } });
    const reversed = await facts();
    expect(reversed.buckets.find((bucket) => bucket.grantId === funded.grants[0].grantId))
      .toMatchObject({ available: 0, reversed: 3, held: 2, consumed: 1, expired: 0 });
    expect(reversed.grants.find((grant) => grant.sourceId === siblingId)).toEqual(siblingGrant);
    expect(reversed.buckets.find((bucket) => bucket.bucketId === siblingBucket.bucketId)).toEqual(siblingBucket);
    expect(reversed.ledger.filter((entry) => entry.bucketId === siblingBucket.bucketId)).toEqual(siblingLedger);
    await fixture.ledger.release({ target: fixture.target, actor: command.actor, reason: "fixture_release", correlationId: command.correlationId,
      requestKey: "release", operationId: held.value.operationId, certification: { kind: "never_started", evidence: "not_dispatched" } });
    expect(await fixture.rewards.reverse(reverse)).toMatchObject({ status: "review", reversal: { reversed: 3, unrecovered: 1 } });
    const after = await facts();
    expect(after.buckets.find((bucket) => bucket.grantId === funded.grants[0].grantId))
      .toMatchObject({ available: 2, reversed: 3, held: 0, consumed: 1, expiresAt: NOW + 2 * DAY });
    expect(after.buckets.find((bucket) => bucket.bucketId === siblingBucket.bucketId)).toEqual(siblingBucket);
    assertConservation(after);
  });

  test("zero economic revoke keeps issuance open", async () => {
    fixture = await createFixture();
    expect(await fixture.store.saveReceipt({ receipt: proposal({ status: "eligible", revoke: 0 }), expectedVersion: 1 })).toBe(true);
    expect(await sourceReceipt("hold")).toBeUndefined();
    await fixture.rewards.fulfill({ rewardId: fixture.rewardId });
    expect((await facts()).buckets[0].available).toBe(6);
    assertConservation(await facts());
  });
});

async function createFixture({ admit = true }: { admit?: boolean } = {}) {
  const native = createSqliteD1({ tables: [promotionCampaignTable, promotionCampaignRevisionTable, promotionClaimTable,
    promotionRewardTable, promotionEnrollmentTable, promotionCodeTable, promotionCodeBatchTable, promotionCheckoutAdmissionTable,
    promotionReferralPaymentTable, promotionReferralPaymentScopeTable, userTable, teamTable, billingBalanceTable, billingBucketTable,
    billingCommerceRequestTable, billingEventTable, billingFulfillmentAttemptTable, billingFulfillmentTable, billingGrantTable,
    billingLedgerTable, billingReceiptTable, billingSourceTable, billingOperationTable, billingAllocationTable] });
  let pause: { arrived: ReturnType<typeof Promise.withResolvers<void>>; resume: ReturnType<typeof Promise.withResolvers<void>> } | undefined;
  let loseResponse = false;
  const database = observeReferralAcceptanceBatches({ database: native.database,
    async beforeFunding() {
      if (pause) {
        const current = pause;
        pause = undefined;
        current.arrived.resolve();
        await current.resume.promise;
      }
    },
    afterAcceptance() {
      if (loseResponse) {
        loseResponse = false;
        throw new Error("lost_acceptance_response");
      }
    },
  });
  let timestamp = NOW;
  const seeded = await createReferralAcceptanceFixture({ database, now: () => timestamp, admit });
  return { ...native, ...seeded,
    setNow(value: number) {
      timestamp = value;
    },
    pauseNextFunding() {
      pause = { arrived: Promise.withResolvers<void>(), resume: Promise.withResolvers<void>() };
      return pause;
    },
    loseNextAcceptanceResponse() {
      loseResponse = true;
    },
  };
}

function proposal({ status, revoke = 0 }: { status: "review" | "eligible"; revoke?: number }): ReferralPaymentReceipt {
  const original = fixture.receipt.originalAward!;
  return { ...fixture.receipt, version: 2, updatedAt: NOW + 1, cumulativeRevokeQuantity: revoke,
    reversalStatus: revoke > 0 ? "pending" : "none", decision: status === "review" ? { status: "review", code: "unknown_amount" }
      : { status, award: { ...original, refundedEligibleMinor: revoke * 100, revokeQuantity: revoke, retainedQuantity: 3 - revoke } } };
}

function sourceReceipt(phase: "owner" | "grant" | "hold" | "revoke") {
  return fixture.db.select().from(billingCommerceRequestTable)
    .where(eq(billingCommerceRequestTable.requestKey, promotionSourceRequestKey({ rewardId: fixture.rewardId, phase }))).get();
}

async function facts() {
  const [sources, grants, buckets, fulfillments, ledger, events, receipts] = await Promise.all([
    fixture.db.select().from(billingSourceTable).orderBy(billingSourceTable.sourceRecordId),
    fixture.db.select().from(billingGrantTable).orderBy(billingGrantTable.grantId),
    fixture.db.select().from(billingBucketTable).orderBy(billingBucketTable.bucketId),
    fixture.db.select().from(billingFulfillmentTable).orderBy(billingFulfillmentTable.id),
    fixture.db.select().from(billingLedgerTable).orderBy(billingLedgerTable.entryId),
    fixture.db.select().from(billingEventTable).orderBy(billingEventTable.eventId),
    fixture.db.select().from(billingCommerceRequestTable).orderBy(billingCommerceRequestTable.id),
  ]);
  return { sources, grants, buckets, fulfillments, ledger, events, receipts };
}

function assertConservation(assets: Awaited<ReturnType<typeof facts>>) {
  for (const bucket of assets.buckets) {
    const entries = assets.ledger.filter((entry) => entry.bucketId === bucket.bucketId);
    for (const component of ["available", "held", "consumed", "expired", "reversed"] as const) {
      expect(bucket[component]).toBe(entries.reduce((sum, entry) => sum + entry[`${component}Delta`], 0));
    }
    expect(bucket.available + bucket.held + bucket.consumed + bucket.expired + bucket.reversed).toBe(6);
  }
}
