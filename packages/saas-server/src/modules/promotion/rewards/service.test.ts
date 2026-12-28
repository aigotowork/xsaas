import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
import { createBillingSourceAssetRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
/** @aiPurpose Verify native Reward state transitions and frozen terms with real SQL and a controlled Billing boundary. */
import { createD1PromotionRewardsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createApplicationPromotionRewardAssets } from "@xsaas/saas-server/composition/promotion/assets.ts";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { createSqliteD1 } from "@xsaas/app/tests/fixtures/sqlite-d1.ts";
import { promotionRewardTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { billingBucketTable, billingGrantTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { userTable, teamTable } from "@xsaas/app/db/schema.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { Fulfillment, GrantFromSourceInput } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import type { PromotionRewardBilling, PromotionRewardsService } from "./contracts";
import { createPromotionRewardsService } from "./service";

vi.mock("server-only", () => ({}));

const NOW = Date.UTC(2028, 0, 31);
const RETRY = 60_000;
const PACKAGE = { id: "fixture-credit", revision: 3 };
let fixture: Awaited<ReturnType<typeof createFixture>>;

beforeEach(async () => {
  fixture = await createFixture();
});
afterEach(() => fixture.sqlite.close());

describe("Reward legal and rejected transitions", () => {
  test.each(["pending", "blocked", "processing"] as const)("RE-01/04 %s resumes the original due recipe", async (status) => {
    const reward = await fixture.seed({ status, nextAttemptAt: NOW });
    expect((await fixture.service.fulfill({ rewardId: reward.rewardId }))?.status).toBe("succeeded");
    expect(fixture.billing.grant).toHaveBeenCalledExactlyOnceWith({ source: { kind: "promotion", rewardId: reward.rewardId },
      target: { workspaceId: fixture.actor.personalWorkspaceId }, packageRef: PACKAGE, quantity: 7, startsAt: NOW, expiresAt: NOW + 172800000 });
    expect((await fixture.row(reward.rewardId))?.attemptCount).toBe(1);
  });

  test.each(["succeeded", "canceled"] as const)("RE-07 %s is final under fulfill and retry", async (status) => {
    const reward = await fixture.seed({ status });
    await fixture.service.fulfill({ rewardId: reward.rewardId });
    expect((await fixture.service.retry({ rewardId: reward.rewardId }))?.status).toBe(status);
    expect(fixture.billing.grant).not.toHaveBeenCalled();
    expect((await fixture.row(reward.rewardId))?.attemptCount).toBe(0);
  });

  test.each(["source_hold_pending", "source_held"])("RE-09/10/11 %s cannot enter issuance from any active state", async (lastError) => {
    for (const status of ["pending", "processing", "blocked"] as const) {
      const reward = await fixture.seed({ status, lastError });
      await fixture.service.retry({ rewardId: reward.rewardId });
      expect((await fixture.row(reward.rewardId))?.status).toBe(status);
    }
    expect(fixture.billing.grant).not.toHaveBeenCalled();
  });

  test("RE-02/03 future starts and an unexpired processing lease cannot issue", async () => {
    const future = await fixture.seed({ startsAt: NOW + 1 });
    const processing = await fixture.seed({ status: "processing", nextAttemptAt: NOW + RETRY });
    expect((await fixture.service.fulfill({ rewardId: future.rewardId }))?.status).toBe("pending");
    expect((await fixture.service.fulfill({ rewardId: processing.rewardId }))?.status).toBe("processing");
    expect(fixture.billing.grant).not.toHaveBeenCalled();
  });

  test.each(["suspended", "unverified", "missing", "wrong_personal_owner"])("RE-05 %s pauses without changing original terms", async (condition) => {
    const reward = await fixture.seed();
    if (condition === "suspended") {
      await fixture.db.update(userTable).set({ bannedAt: new Date(NOW) }).where(eq(userTable.id, fixture.actor.userId));
    } else if (condition === "unverified") {
      await fixture.db.update(userTable).set({ emailVerified: false }).where(eq(userTable.id, fixture.actor.userId));
    } else if (condition === "missing") {
      await fixture.db.delete(userTable).where(eq(userTable.id, fixture.actor.userId));
    } else {
      await fixture.db.update(teamTable).set({ personalOwnerId: "another-user" }).where(eq(teamTable.id, fixture.actor.personalWorkspaceId));
    }
    expect((await fixture.service.fulfill({ rewardId: reward.rewardId }))?.status).toBe("pending");
    expect(await fixture.row(reward.rewardId)).toMatchObject({ startsAt: reward.startsAt, expiresAt: reward.expiresAt,
      packageId: reward.packageId, packageRevision: reward.packageRevision, quantity: reward.quantity,
      nextAttemptAt: NOW + RETRY, lastError: "recipient_not_ready", attemptCount: 0 });
    expect(fixture.billing.grant).not.toHaveBeenCalled();
  });

  test.each([
    { label: "dependency error", error: new Error("offline"), status: "pending", lastError: "storage_unavailable" },
    { label: "missing catalog", error: new Error("catalog_unknown_definition"), status: "blocked", lastError: "rule_missing" },
    { label: "closed source", error: new ActionError("billing_invalid_grant", "source_canceled"), status: "canceled", lastError: "billing_invalid_grant" },
    { label: "held source", error: new ActionError("billing_invalid_grant", "source_held"), status: "blocked", lastError: "source_held" },
  ])("RE-06 $label preserves recoverable or final meaning", async ({ error, status, lastError }) => {
    const reward = await fixture.seed();
    fixture.billing.grant.mockRejectedValueOnce(error);
    expect((await fixture.service.fulfill({ rewardId: reward.rewardId }))?.status).toBe(status);
    expect(await fixture.row(reward.rewardId)).toMatchObject({ status, lastError, nextAttemptAt: NOW + RETRY });
  });

  test("RE-06 only a fully delivered recipe succeeds", async () => {
    const reward = await fixture.seed();
    fixture.billing.grant.mockImplementationOnce(async (input) => ({ fulfillments: [delivery({ input, status: "succeeded" }), delivery({ input, status: "scheduled", id: "later" })] }));
    expect((await fixture.service.fulfill({ rewardId: reward.rewardId }))?.status).toBe("pending");
    expect(await fixture.row(reward.rewardId)).toMatchObject({ fulfillmentIds: [`delivery:${reward.rewardId}`, "later"] });
  });

  test.each(["blocked", "retry_wait", "canceled", "processing"] as const)("RE-06 Billing $0 retains its original delivery meaning", async (status) => {
    const reward = await fixture.seed();
    fixture.billing.grant.mockImplementationOnce(async (input) => ({ fulfillments: [delivery({ input, status })] }));
    const result = await fixture.service.fulfill({ rewardId: reward.rewardId });
    expect(result?.status).toBe(status === "blocked" ? "blocked" : status === "canceled" ? "canceled" : "pending");
    expect(result?.fulfillmentIds).toEqual([`delivery:${reward.rewardId}`]);
  });

  test("RE-06 an empty effect response cannot claim successful credit", async () => {
    const reward = await fixture.seed();
    fixture.billing.grant.mockResolvedValueOnce({ fulfillments: [] });
    expect((await fixture.service.fulfill({ rewardId: reward.rewardId }))?.status).toBe("blocked");
    expect((await fixture.row(reward.rewardId))?.lastError).toBe("empty_fulfillment");
  });

  test("RE-01 duplicate dispatch acquires one SQL processing slot", async () => {
    const reward = await fixture.seed();
    await Promise.all(Array.from({ length: 4 }, () => fixture.service.fulfill({ rewardId: reward.rewardId })));
    expect(fixture.billing.grant).toHaveBeenCalledTimes(1);
    expect(await fixture.row(reward.rewardId)).toMatchObject({ status: "succeeded", attemptCount: 1 });
  });
});

describe("Reward ordered recovery and compensation", () => {
  test("RE-04 response loss retries the exact same source and times after the lease", async () => {
    const reward = await fixture.seed();
    fixture.billing.grant.mockRejectedValueOnce(new Error("lost_response"));
    await fixture.service.fulfill({ rewardId: reward.rewardId });
    fixture.setNow(NOW + RETRY);
    expect(await fixture.service.recover()).toMatchObject({ examined: 1, succeeded: 1 });
    expect(fixture.billing.grant.mock.calls[1]).toEqual(fixture.billing.grant.mock.calls[0]);
    expect(await fixture.row(reward.rewardId)).toMatchObject({ startsAt: NOW, expiresAt: reward.expiresAt, attemptCount: 2 });
  });

  test("RE-08 cancel survives a lost closure response and never reenters grant", async () => {
    const reward = await fixture.seed({ startsAt: NOW + 5 * RETRY });
    fixture.billing.revoke.mockRejectedValueOnce(new Error("lost_closure"));
    await expect(fixture.service.cancel({ rewardId: reward.rewardId })).rejects.toThrow("lost_closure");
    expect(await fixture.row(reward.rewardId)).toMatchObject({ status: "canceled", lastError: "cancellation_pending", canceledAt: NOW });
    fixture.setNow(NOW + RETRY);
    expect(await fixture.service.recover()).toMatchObject({ examined: 1, canceled: 1 });
    await fixture.service.retry({ rewardId: reward.rewardId });
    expect(fixture.billing.grant).not.toHaveBeenCalled();
    expect(fixture.billing.revoke).toHaveBeenCalledTimes(2);
  });

  test("RE-09/10 an initial partial-refund hold recovers before its future startsAt", async () => {
    const reward = await fixture.seed({ status: "blocked", lastError: "source_hold_pending", startsAt: NOW + 5 * RETRY });
    expect(await fixture.service.recover()).toMatchObject({ examined: 1, blocked: 1 });
    expect(fixture.billing.hold).toHaveBeenCalledExactlyOnceWith({ source: { kind: "promotion", rewardId: reward.rewardId }, target: { workspaceId: fixture.actor.personalWorkspaceId } });
    fixture.setNow(NOW + 10 * RETRY);
    await fixture.service.retry({ rewardId: reward.rewardId });
    expect((await fixture.service.recover()).examined).toBe(0);
    expect(fixture.billing.grant).not.toHaveBeenCalled();
  });

  test("RE-10 global recovery can deliver another due Reward without issuing a held future source", async () => {
    const held = await fixture.seed({ status: "blocked", lastError: "source_hold_pending", startsAt: NOW + 5 * RETRY });
    const due = await fixture.seed();
    expect(await fixture.service.recover()).toMatchObject({ examined: 2, blocked: 1, succeeded: 1 });
    expect(await fixture.row(held.rewardId)).toMatchObject({ status: "blocked", lastError: "source_held", attemptCount: 0 });
    expect(fixture.billing.hold).toHaveBeenCalledExactlyOnceWith({ source: { kind: "promotion", rewardId: held.rewardId },
      target: { workspaceId: fixture.actor.personalWorkspaceId } });
    expect(fixture.billing.grant).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ source: { kind: "promotion", rewardId: due.rewardId } }));
    fixture.setNow(NOW + 10 * RETRY);
    expect((await fixture.service.recover()).examined).toBe(0);
    await fixture.service.retry({ rewardId: held.rewardId });
    expect(fixture.billing.grant).toHaveBeenCalledTimes(1);
  });

  test("RE-09 lost hold response keeps the durable intent and recovery never calls grant", async () => {
    const reward = await fixture.seed();
    fixture.billing.hold.mockRejectedValueOnce(new Error("hold_response_lost"));
    await expect(fixture.service.hold({ rewardId: reward.rewardId })).rejects.toThrow("hold_response_lost");
    expect(await fixture.row(reward.rewardId)).toMatchObject({ status: "blocked", lastError: "source_hold_pending" });
    await fixture.service.retry({ rewardId: reward.rewardId });
    expect(fixture.billing.grant).not.toHaveBeenCalled();
    fixture.setNow(NOW + RETRY);
    expect(await fixture.service.recover()).toMatchObject({ examined: 1, blocked: 1 });
    expect((await fixture.row(reward.rewardId))?.lastError).toBe("source_held");
  });

  test("RE-05 unban resumes the pinned occurrence after its retry boundary", async () => {
    const reward = await fixture.seed();
    await fixture.db.update(userTable).set({ bannedAt: new Date(NOW) }).where(eq(userTable.id, fixture.actor.userId));
    await fixture.service.fulfill({ rewardId: reward.rewardId });
    fixture.setNow(NOW + RETRY - 1);
    expect((await fixture.service.recover()).examined).toBe(0);
    await fixture.db.update(userTable).set({ bannedAt: null }).where(eq(userTable.id, fixture.actor.userId));
    fixture.setNow(NOW + RETRY);
    expect(await fixture.service.recover()).toMatchObject({ examined: 1, succeeded: 1 });
    expect(fixture.billing.grant.mock.calls[0][0]).toMatchObject({ startsAt: NOW, expiresAt: reward.expiresAt, quantity: reward.quantity });
  });

  test.each(["cancel", "hold"] as const)("RE-08/09 %s during Billing dispatch cannot be overwritten by its late success", async (command) => {
    const reward = await fixture.seed();
    fixture.billing.grant.mockImplementationOnce(async (input) => {
      await fixture.service[command]({ rewardId: reward.rewardId });
      return { fulfillments: [delivery({ input })] };
    });
    const result = await fixture.service.fulfill({ rewardId: reward.rewardId });
    expect(result?.status).toBe(command === "cancel" ? "canceled" : "blocked");
    expect((await fixture.row(reward.rewardId))?.lastError).toBe(command === "cancel" ? null : "source_held");
  });

  test("RE-13 unissued partial refund holds and returns review instead of issuing gross", async () => {
    const reward = await fixture.seed();
    fixture.billing.reverse.mockRejectedValueOnce(new ActionError("billing_not_found", "source_not_found"));
    const result = await fixture.service.reverse({ rewardId: reward.rewardId, originalQuantity: 7, cumulativeRevokeQuantity: 1,
      evidenceId: "refund", requestKey: "refund:partial" });
    expect(result.status).toBe("review");
    expect(result.reward?.status).toBe("blocked");
    expect(fixture.billing.grant).not.toHaveBeenCalled();
    await fixture.service.retry({ rewardId: reward.rewardId });
    expect(fixture.billing.grant).not.toHaveBeenCalled();
  });

  test("RE-14 full closure wins over a later partial refund", async () => {
    const reward = await fixture.seed({ status: "succeeded" });
    const input = { rewardId: reward.rewardId, originalQuantity: 7, evidenceId: "refund", requestKey: "refund:full" };
    expect((await fixture.service.reverse({ ...input, cumulativeRevokeQuantity: 7 })).status).toBe("succeeded");
    expect((await fixture.service.reverse({ ...input, requestKey: "refund:stale", cumulativeRevokeQuantity: 2 })).status).toBe("succeeded");
    expect(fixture.billing.reverse).not.toHaveBeenCalled();
    expect(fixture.billing.revoke).toHaveBeenCalledTimes(2);
  });

  test("RE-12/14 full cancellation reports held/consumed review and never delegates pooled adjustment", async () => {
    const reward = await fixture.seed({ status: "succeeded" });
    fixture.billing.revoke.mockResolvedValueOnce({ fulfillments: [], revocations: [
      { grantId: "original-grant", reversed: 3, held: 2, consumed: 2, requiresReview: true },
    ], requiresReview: true });
    const result = await fixture.service.reverse({ rewardId: reward.rewardId, originalQuantity: 7, cumulativeRevokeQuantity: 7, evidenceId: "full-refund", requestKey: "reverse:full" });
    expect(result.status).toBe("review");
    expect(result.reward?.status).toBe("canceled");
    expect((await fixture.row(reward.rewardId))?.lastError).toBe("reversal_requires_review");
    expect(fixture.billing.reverse).not.toHaveBeenCalled();
    expect(fixture.billing.grant).not.toHaveBeenCalled();
  });

  test.each(["source_incomplete", "unsupported_effects"] as const)("RE-13 %s enters hold and review even after a delivered Reward", async (code) => {
    const reward = await fixture.seed({ status: "succeeded" });
    fixture.billing.reverse.mockResolvedValueOnce({ originalQuantity: 7, requestedQuantity: 2, cumulativeQuantity: 0,
      reversed: 0, held: 0, consumed: 0, unrecovered: 0, requiresReview: true, effects: [], code });
    const result = await fixture.service.reverse({ rewardId: reward.rewardId, originalQuantity: 7, cumulativeRevokeQuantity: 2, evidenceId: "refund", requestKey: "partial" });
    expect(result.status).toBe("review");
    expect(result.reward?.status).toBe("blocked");
    expect(fixture.billing.hold).toHaveBeenCalledTimes(1);
    expect((await fixture.row(reward.rewardId))?.lastError).toBe("source_held");
  });

  test.each([-1, 1.5, 8, NaN])("RE-12 rejects invalid cumulative quantity %s before any effect", async (cumulativeRevokeQuantity) => {
    const reward = await fixture.seed({ status: "succeeded" });
    await expect(fixture.service.reverse({ rewardId: reward.rewardId, originalQuantity: 7, cumulativeRevokeQuantity, evidenceId: "refund", requestKey: "invalid" })).rejects.toThrow("promotion_invalid_reversal");
    for (const method of Object.values(fixture.billing)) {
      expect(method).not.toHaveBeenCalled();
    }
  });

  test.each([
    { originalQuantity: 6, evidenceId: "refund", requestKey: "wrong-original" },
    { originalQuantity: 7, evidenceId: "", requestKey: "missing-evidence" },
    { originalQuantity: 7, evidenceId: "refund", requestKey: "" },
  ])("RE-12 requires the stored quantity and complete reversal identity: $requestKey", async (identity) => {
    const reward = await fixture.seed({ status: "succeeded" });
    await expect(fixture.service.reverse({ rewardId: reward.rewardId, cumulativeRevokeQuantity: 2, ...identity }))
      .rejects.toThrow("promotion_invalid_reversal");
    expect(await fixture.row(reward.rewardId)).toEqual(reward);
    for (const method of Object.values(fixture.billing)) {
      expect(method).not.toHaveBeenCalled();
    }
  });

  test("RE-12 no-change quantity and unknown reward cannot create any source", async () => {
    const reward = await fixture.seed({ status: "succeeded" });
    expect((await fixture.service.reverse({ rewardId: reward.rewardId, originalQuantity: 7, cumulativeRevokeQuantity: 0, evidenceId: "refund", requestKey: "zero" })).status).toBe("succeeded");
    expect(await fixture.service.fulfill({ rewardId: "missing" })).toBeNull();
    expect(await fixture.service.cancel({ rewardId: "missing" })).toEqual({ reward: null, requiresReview: false });
    expect(await fixture.service.hold({ rewardId: "missing" })).toBeNull();
    for (const method of Object.values(fixture.billing)) {
      expect(method).not.toHaveBeenCalled();
    }
  });

  test("RE-15 recovery is bounded and one delivery failure does not skip other rewards", async () => {
    await fixture.seed();
    await fixture.seed();
    await fixture.seed();
    fixture.billing.grant.mockRejectedValueOnce(new Error("one_dependency_failed"));
    expect(await fixture.service.recover({ limit: 2 })).toMatchObject({ examined: 2, succeeded: 1, pending: 1 });
    expect(await fixture.service.recover({ limit: 2 })).toMatchObject({ examined: 1, succeeded: 1 });
    expect((await fixture.service.recover()).examined).toBe(0);
  });

  test("RE-15 a large requested page cannot exceed fifty persisted occurrences", async () => {
    for (let index = 0; index < 51; index++) {
      await fixture.seed();
    }
    expect(await fixture.service.recover({ limit: Number.MAX_SAFE_INTEGER })).toMatchObject({ examined: 50, succeeded: 50 });
    expect(fixture.billing.grant).toHaveBeenCalledTimes(50);
    expect(await fixture.service.recover()).toMatchObject({ examined: 1, succeeded: 1 });
  });
});

async function createFixture() {
  const { sqlite, database } = createSqliteD1({ tables: [promotionRewardTable, userTable, teamTable, billingGrantTable, billingBucketTable] });
  const db = drizzle(database.withSession("first-primary"));
  const user = await db.insert(userTable).values({ email: `${crypto.randomUUID()}@example.com`, emailVerified: true, emailVerifiedAt: new Date(NOW) }).returning().get();
  const workspace = await db.insert(teamTable).values({ name: "State fixture", slug: crypto.randomUUID(), personalOwnerId: user.id }).returning().get();
  const actor = { userId: user.id, personalWorkspaceId: workspace.id, verified: true, suspended: false };
  let timestamp = NOW;
  const billing = {
    grant: vi.fn<PromotionRewardBilling["grant"]>(async (input) => ({ fulfillments: [delivery({ input })] })),
    hold: vi.fn<PromotionRewardBilling["hold"]>(async () => ({ fulfillments: [] })),
    revoke: vi.fn<PromotionRewardBilling["revoke"]>(async () => ({ fulfillments: [], revocations: [], requiresReview: false })),
    reverse: vi.fn<PromotionRewardBilling["reverse"]>(),
  };
  const runtime = () => createTestBillingRuntime({ database, now: timestamp });
  const service: PromotionRewardsService = createPromotionRewardsService({ repo: createD1PromotionRewardsRepo({ database: database.withSession("first-primary") }), assets: createApplicationPromotionRewardAssets({ repo: createBillingSourceAssetRepo({ db }), runtime }), now: () => timestamp, billing: billing });
  return { sqlite, db, actor, billing, service,
    setNow(value: number) {
      timestamp = value;
    },
    row: (rewardId: string) => db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, rewardId)).get(),
    seed: (input: Partial<Pick<typeof promotionRewardTable.$inferInsert, "status" | "lastError" | "startsAt" | "nextAttemptAt">> = {}) => db.insert(promotionRewardTable).values({
      claimId: crypto.randomUUID(), campaignId: "campaign", campaignRevision: 1, ruleKey: "gift", sourceKind: "verification", sourceId: user.id,
      targetUserId: user.id, workspaceId: workspace.id, packageId: PACKAGE.id, packageRevision: PACKAGE.revision,
      quantity: 7, budgetUnits: 7, startsAt: NOW, expiresAt: NOW + 172800000, occurrence: 0, status: "pending", fulfillmentIds: [],
      attemptCount: 0, nextAttemptAt: NOW, createdAt: NOW, updatedAt: NOW, ...input,
    }).returning().get(),
  };
}

function delivery({ input, status = "succeeded", id = `delivery:${input.source.rewardId}` }: {
  input: GrantFromSourceInput; status?: Fulfillment["status"]; id?: string;
}): Fulfillment {
  return { id, workspaceId: input.target.workspaceId, sourceId: input.source.rewardId, status, code: null, grantId: `grant:${id}`, attempts: [],
    effect: { key: `effect:${id}`, target: input.target, packageRef: input.packageRef, quantity: input.quantity,
      startsAt: input.startsAt, expiresAt: input.expiresAt, periodEnd: input.expiresAt, anchor: input.startsAt,
      sourceId: input.source.rewardId, sourceKind: "promotion", actorId: "system:promotion", reason: "promotion_reward",
      effect: { id: "credits", kind: "credit_grant", wallet: { id: "wallet", revision: 1 }, amount: 1,
        eligibility: "explicit_grant", schedule: { kind: "payment_once" }, expiry: { kind: "after_days", days: 2 } } } };
}
