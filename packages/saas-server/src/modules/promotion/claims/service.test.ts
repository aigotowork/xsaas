/** @aiPurpose Prove core admission SQL, limits, schedule identity and atomic budget retention on SQLite. */
import { createD1PromotionClaimsRepo, promotionUsageQuery } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { describe, expect, test, vi } from "vitest";
import { createPromotionClaimsService } from "./service";
import { PROMOTION_CHECKOUT_PERIOD_KEY } from "../queries/usage";
import type { PromotionClaimInput } from "../contracts";
import { NOW, sqlite, race, runtime, setup, command, value, counts } from "./service.fixture.ts";
vi.mock("server-only", () => ({}));

describe("Promotion production SQL on SQLite", () => {
  test.each(["unverified", "suspended", "disabled", "other_workspace", "other_user", "resource", "not_started", "ended", "wrong_event", "missing_campaign", "missing_rule"] as const)("new admission refuses %s without durable effects", async (guard) => {
    setup({});
    const input = command({ user: "guarded", key: "guarded" });
    let timestamp = NOW;
    let code = "target_mismatch";
    if (guard === "unverified" || guard === "suspended") {
      input.actor.verified = guard !== "unverified";
      input.actor.suspended = guard === "suspended";
      code = guard;
    } else if (guard === "disabled") {
      code = "disabled";
    } else if (guard === "other_workspace") {
      input.target.workspaceId = "shared-workspace";
    } else if (guard === "other_user") {
      input.target.userId = "beneficiary";
    } else if (guard === "resource") {
      input.target.resource = { kind: "project", id: "project" };
    } else if (guard === "not_started" || guard === "ended") {
      timestamp = guard === "not_started" ? NOW - 2 : NOW + 400_000_000;
      code = guard;
    } else if (guard === "wrong_event") {
      input.source.kind = "verification";
      code = "not_eligible";
    } else {
      input[guard === "missing_campaign" ? "campaignId" : "ruleKey"] = "missing";
      code = "not_found";
    }
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => guard !== "disabled", now: () => timestamp, newId: createRandomId });
    const error = { code, ...(guard === "not_started" ? { retryAt: NOW - 1 } : {}) };
    const preview = await claims.preview(input);
    expect(preview.ok ? preview.value.failure : preview.error).toEqual(error);
    expect(await claims.claim(input)).toEqual({ ok: false, error });
    expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
  });

  test.each(["target", "resource", "source", "period", "enrollment", "code", "predecessor", "product", "registration"] as const)("a committed request rejects changed immutable %s", async (field) => {
    setup({});
    const input = command({ user: "receipt-owner", key: "immutable" });
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    const original = value(await claims.claim(input));
    const changed = structuredClone(input);
    if (field === "target") {
      changed.target.workspaceId = "different-personal";
    } else if (field === "resource") {
      changed.target.resource = { kind: "project", id: "project" };
    } else if (field === "source") {
      changed.source.sourceId = "different-source";
    } else if (field === "period") {
      changed.periodKey = "different-period";
    } else if (field === "enrollment") {
      changed.enrollmentId = "different-enrollment";
    } else if (field === "code") {
      changed.codeId = "different-code";
    } else if (field === "predecessor") {
      changed.previousClaimId = "different-predecessor";
    } else if (field === "product") {
      changed.productRef = { id: "different-product", revision: 2 };
    } else {
      changed.registeredAt = NOW - 1000;
    }
    expect(await claims.claim(changed)).toEqual({ ok: false, error: { code: "request_conflict" } });
    const replay = value(await claims.claim(input));
    expect(replay).toEqual({ ...original, replayed: true });
    expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
  });

  test("receipt recovery precedes new admission gates and returns current reward state", async () => {
    setup({ campaignClaims: 1, budgetUnits: 10 });
    const input = command({ user: "recover", key: "recover" });
    const original = value(await createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId }).claim(input));
    sqlite.exec("UPDATE promotion_campaign SET state='ended'; UPDATE promotion_reward SET status='succeeded'");
    const closed = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => false, now: () => NOW + 500_000_000, newId: createRandomId });
    const replay = value(await closed.claim({ ...input, actor: { ...input.actor, suspended: true, verified: false } }));
    expect(replay).toMatchObject({ replayed: true, claim: original.claim, rewards: [{ rewardId: original.rewards[0].rewardId, status: "succeeded" }] });
    expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
  });

  test("a failed later occurrence rolls back claim, every reward and enrollment link", async () => {
    setup({ onboarding: true, finite: true });
    sqlite.prepare(`INSERT INTO promotion_enrollment ("enrollmentId","userId","campaignId","ruleKey","campaignRevision","sourceKind","sourceId","targetUserId","workspaceId","startsAt","createdAt")
      VALUES ('rollback','owner','campaign','claim',1,'onboarding','registration','owner','personal-owner',?,?)`).run(NOW, NOW);
    sqlite.exec("CREATE TRIGGER fail_later_reward BEFORE INSERT ON promotion_reward WHEN NEW.occurrence=2 BEGIN SELECT RAISE(ABORT,'injected_later_reward_failure'); END");
    const input = { ...command({ user: "owner", key: "rollback" }), enrollmentId: "rollback", source: { kind: "onboarding" as const, sourceId: "registration" } };
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    await expect(claims.claim(input)).rejects.toThrow("injected_later_reward_failure");
    expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
    expect(sqlite.prepare('SELECT claimId FROM promotion_enrollment').get()?.claimId).toBeNull();
    sqlite.exec("DROP TRIGGER fail_later_reward");
    const receipt = value(await claims.claim(input));
    expect(counts()).toEqual({ claims: 1, rewards: 3, budget: 30 });
    expect(sqlite.prepare('SELECT claimId FROM promotion_enrollment').get()?.claimId).toBe(receipt.claim.claimId);
  });

  test("canceled commitments retain their reserved budget", async () => {
    setup({ budgetUnits: 30, finite: true });
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    value(await claims.claim(command({ user: "canceled", key: "canceled" })));
    sqlite.exec("UPDATE promotion_reward SET status='canceled'");
    expect(await claims.claim(command({ user: "next", key: "next" }))).toEqual({ ok: false, error: { code: "budget_exhausted" } });
    expect(counts()).toEqual({ claims: 1, rewards: 3, budget: 30 });
  });

  test("claim reads retain actor scope across equal-timestamp pagination", async () => {
    setup({});
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    const input = command({ user: "owner", key: "first" });
    const receipts = [];
    for (const periodKey of ["one", "two", "three"]) {
      receipts.push(value(await claims.claim({ ...input, periodKey, requestKey: periodKey })));
    }
    const stranger = command({ user: "stranger", key: "stranger" }).actor;
    value(await claims.claim(command({ user: "stranger", key: "stranger" })));
    expect(await claims.getMine({ actor: stranger, claimId: receipts[0].claim.claimId })).toBeNull();
    const expected = receipts.map((receipt) => receipt.claim.claimId).sort().reverse();
    const first = await claims.listMine({ actor: input.actor, page: { limit: 2 } });
    expect(first.items.map((claim) => claim.claimId)).toEqual(expected.slice(0, 2));
    expect(first.nextCursor).toBeTruthy();
    const next = await claims.listMine({ actor: input.actor, page: { limit: 2, cursor: first.nextCursor! } });
    expect(next.items.map((claim) => claim.claimId)).toEqual(expected.slice(2));
    expect(next.nextCursor).toBeNull();
    expect(await claims.getLatestForRule({ actor: input.actor, campaignId: input.campaignId, ruleKey: input.ruleKey })).toMatchObject({ claim: { claimId: expected[0] } });
    expect(await claims.getLatestForRule({ actor: input.actor, campaignId: "other-campaign", ruleKey: input.ruleKey })).toBeNull();
  });

  test("mixed checkout and reward campaign counts share a population without counting no-offer receipts", async () => {
    setup({ campaignClaims: 2 });
    const insert = sqlite.prepare('INSERT INTO promotion_checkout_admission ("admissionId","scopeKey","requestKey","requestPayload",snapshot,"createdAt") VALUES (?,?,?,?,?,?)');
    insert.run("no-offer", "scope-no-offer", "no-offer", "no-offer", null, NOW);
    insert.run("discount", "scope-discount", "discount", "discount", JSON.stringify({ campaignId: "campaign", actorId: "buyer" }), NOW);
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    expect((await claims.claim(command({ user: "reward-user", key: "reward" }))).ok).toBe(true);
    expect(await claims.claim(command({ user: "other-user", key: "other" }))).toEqual({ ok: false, error: { code: "limit_reached" } });
    const usage = promotionUsageQuery({ campaignIds: ["campaign", "empty-campaign"], actorUserId: "buyer", periodKey: PROMOTION_CHECKOUT_PERIOD_KEY });
    expect(sqlite.prepare(usage.query).all(...usage.values)).toEqual([
      { campaignId: "campaign", campaignClaims: 2, userClaims: 1, userPeriodClaims: 1, budgetUnits: 10, alreadyClaimed: 0 },
      { campaignId: "empty-campaign", campaignClaims: 0, userClaims: 0, userPeriodClaims: 0, budgetUnits: 0, alreadyClaimed: 0 },
    ]);
    expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
  });

  test("a welcome claim consumes actor total but not the independent checkout period allowance", async () => {
    setup({ userClaims: 5, userPeriodClaims: 1 });
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    const initial = { ...command({ user: "buyer", key: "welcome" }), periodKey: "registration" };
    value(await claims.claim(initial));
    const usage = promotionUsageQuery({ campaignIds: ["campaign"], actorUserId: "buyer", periodKey: PROMOTION_CHECKOUT_PERIOD_KEY });
    expect(sqlite.prepare(usage.query).get(...usage.values)).toMatchObject({ campaignClaims: 1, userClaims: 1, userPeriodClaims: 0 });
    sqlite.prepare('INSERT INTO promotion_checkout_admission ("admissionId","scopeKey","requestKey","requestPayload",snapshot,"createdAt") VALUES (?,?,?,?,?,?)')
      .run("discount", "scope", "discount", "discount", JSON.stringify({ campaignId: "campaign", actorId: "buyer" }), NOW);
    expect(sqlite.prepare(usage.query).get(...usage.values)).toMatchObject({ campaignClaims: 2, userClaims: 2, userPeriodClaims: 1 });
    expect(await claims.claim({ ...initial, requestKey: "checkout-period", periodKey: PROMOTION_CHECKOUT_PERIOD_KEY })).toEqual({ ok: false, error: { code: "limit_reached" } });
    expect((await claims.claim({ ...initial, requestKey: "another-period", periodKey: "another-period" })).ok).toBe(true);
    expect(counts()).toEqual({ claims: 2, rewards: 2, budget: 20 });
  });

  test("a checkout winning the last slot after core preflight gates every core effect", async () => {
    setup({ campaignClaims: 1 });
    race.beforeBatch = () => sqlite.prepare('INSERT INTO promotion_checkout_admission ("admissionId","scopeKey","requestKey","requestPayload",snapshot,"createdAt") VALUES (?,?,?,?,?,?)')
      .run("last-slot", "scope", "last-slot", "last-slot", JSON.stringify({ campaignId: "campaign", actorId: "buyer" }), NOW);
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    expect(await claims.claim(command({ user: "reward-user", key: "reward" }))).toEqual({ ok: false, error: { code: "limit_reached" } });
    expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
  });

  test.each(["userClaims", "userPeriodClaims"] as const)("a checkout winning %s after preflight cannot over-admit a package", async (limit) => {
    setup({ [limit]: 1 });
    const input = command({ user: "buyer", key: "package" });
    race.beforeBatch = () => sqlite.prepare('INSERT INTO promotion_checkout_admission ("admissionId","scopeKey","requestKey","requestPayload",snapshot,"createdAt") VALUES (?,?,?,?,?,?)')
      .run("last-user-slot", "scope", "last-user-slot", "last-user-slot", JSON.stringify({ campaignId: "campaign", actorId: "buyer", periodKey: limit === "userClaims" ? "different-period" : input.periodKey }), NOW);
    expect(await createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId }).claim(input)).toEqual({ ok: false, error: { code: "limit_reached" } });
    expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
  });

  test("state revoked after preview writes zero claim/reward rows", async () => {
    setup({});
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    const input = command({ user: "paused", key: "paused" });
    expect(value(await claims.preview(input)).eligible).toBe(true);
    race.beforeBatch = () => sqlite.exec("UPDATE promotion_campaign SET state='paused'");
    expect(await claims.claim(input)).toEqual({ ok: false, error: { code: "not_active" } });
    expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
  });

  test("concurrent last slot and zero-row guard leave exactly one claim/reward", async () => {
    setup({ campaignClaims: 1 });
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    const results = await Promise.all(Array.from({ length: 5 }, (_, index) => claims.claim(command({ user: `user-${index}`, key: `key-${index}` }))));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
  });

  test("finite promise budget is all-or-nothing and retries keep exact reward identities", async () => {
    setup({ budgetUnits: 30, finite: true });
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    const input = command({ user: "promise", key: "promise" });
    const results = await Promise.all(Array.from({ length: 4 }, () => claims.claim(input)));
    const first = value(results[0]);
    expect(results.map((result) => value(result).claim.claimId)).toEqual(Array(4).fill(first.claim.claimId));
    expect(first.rewards.map((reward) => reward.startsAt)).toEqual([NOW, NOW + 86_400_000, NOW + 172_800_000]);
    expect(counts()).toEqual({ claims: 1, rewards: 3, budget: 30 });
    expect(await claims.claim(command({ user: "other", key: "other" }))).toEqual({ ok: false, error: { code: "budget_exhausted" } });
    sqlite.exec("UPDATE promotion_campaign SET state='ended'");
    const closed = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => false, now: () => NOW + 99_000_000, newId: createRandomId });
    expect(value(await closed.claim(input)).rewards.map((reward) => reward.rewardId)).toEqual(first.rewards.map((reward) => reward.rewardId));
  });

  test("changed request parameters refuse while publication cannot reopen business identity", async () => {
    setup({});
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    const input = command({ user: "replay", key: "replay" });
    value(await claims.claim(input));
    expect(await claims.claim({ ...input, periodKey: "other" })).toEqual({ ok: false, error: { code: "request_conflict" } });
    sqlite.exec(`INSERT INTO promotion_campaign_revision SELECT 'revision2',"campaignId",2,terms,"publishedAt" FROM promotion_campaign_revision; UPDATE promotion_campaign SET activeRevision=2`);
    expect(await claims.claim({ ...input, requestKey: "new-key" })).toEqual({ ok: false, error: { code: "already_claimed" } });
    expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
  });

  test("rolling predecessor and interval gate new effects in the INSERT", async () => {
    setup({ rolling: true });
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    const first = value(await claims.claim({ ...command({ user: "rolling", key: "first" }), previousClaimId: null, periodKey: "rolling:first" }));
    const next = { ...command({ user: "rolling", key: "second" }), previousClaimId: first.claim.claimId, periodKey: `rolling:${first.claim.claimId}` };
    expect(await claims.claim({ ...next, now: NOW + 1000 })).toEqual({ ok: false, error: { code: "not_started", retryAt: NOW + 3_600_000 } });
    const results = await Promise.all(Array.from({ length: 4 }, () => claims.claim({ ...next, now: NOW + 3_600_000 })));
    expect(new Set(results.map((result) => value(result).claim.claimId)).size).toBe(1);
    expect(await claims.claim({ ...next, requestKey: "stale", periodKey: "stale", now: NOW + 7_200_000 })).toEqual({ ok: false, error: { code: "already_claimed" } });
    expect(counts()).toEqual({ claims: 2, rewards: 2, budget: 20 });
  });

  test("code and batch aggregate caps use the same guarded claim insert", async () => {
    setup({ redemption: true });
    sqlite.exec(`INSERT INTO promotion_code_batch (batchId,campaignId,ruleKey,label,count,maximumClaims,disabledAt,createdAt) VALUES ('batch','campaign','claim','Codes',2,1,NULL,${NOW});
      INSERT INTO promotion_code VALUES ('code-a','batch','campaign','claim','A',5,5,${NOW},${NOW + 10_000},NULL,${NOW});
      INSERT INTO promotion_code VALUES ('code-b','batch','campaign','claim','B',5,5,${NOW},${NOW + 10_000},NULL,${NOW})`);
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    const results = await Promise.all(["a", "b"].map((suffix) => claims.claim({ ...command({ user: `user-${suffix}`, key: suffix }), codeId: `code-${suffix}`, source: { kind: "redemption", sourceId: suffix } })));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.some((result) => !result.ok && result.error.code === "limit_reached")).toBe(true);
    expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
  });

  test("code startsAt refusal and retryAt agree between preview and mutation", async () => {
    setup({ redemption: true });
    sqlite.exec(`INSERT INTO promotion_code_batch (batchId,campaignId,ruleKey,label,count,maximumClaims,disabledAt,createdAt) VALUES ('batch','campaign','claim','Codes',1,5,NULL,${NOW});
      INSERT INTO promotion_code VALUES ('future','batch','campaign','claim','FUTURE',5,5,${NOW + 1000},${NOW + 10_000},NULL,${NOW})`);
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    const input = { ...command({ user: "future", key: "future" }), codeId: "future", source: { kind: "redemption" as const, sourceId: "future" } };
    const refusal = { ok: false, error: { code: "not_started", retryAt: NOW + 1000 } };
    expect(await claims.preview(input)).toEqual(refusal);
    expect(await claims.claim(input)).toEqual(refusal);
    expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
  });

  test("enrollment authorizes fixed referrer target and atomically links all occurrences", async () => {
    setup({ onboarding: true, finite: true });
    sqlite.prepare(`INSERT INTO promotion_enrollment ("enrollmentId","userId","campaignId","ruleKey","campaignRevision","sourceKind","sourceId","targetUserId","workspaceId","startsAt","createdAt")
      VALUES ('enrollment','invitee','campaign','claim',1,'onboarding','registration','referrer','personal-referrer',?,?)`).run(NOW, NOW);
    sqlite.exec("UPDATE promotion_campaign SET state='ended'");
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => false, now: () => NOW + 1000, newId: createRandomId });
    const receipt = value(await claims.claim({ ...command({ user: "invitee", key: "enrolled" }), enrollmentId: "enrollment",
      target: { userId: "referrer", workspaceId: "personal-referrer" }, source: { kind: "onboarding", sourceId: "registration" } }));
    expect(receipt.rewards[0].startsAt).toBe(NOW);
    expect(sqlite.prepare('SELECT claimId FROM promotion_enrollment').get()?.claimId).toBe(receipt.claim.claimId);
    expect(await claims.claim({ ...command({ user: "invitee", key: "forged" }), enrollmentId: "enrollment", source: { kind: "onboarding", sourceId: "registration" } })).toEqual({ ok: false, error: { code: "target_mismatch" } });
    expect(counts()).toEqual({ claims: 1, rewards: 3, budget: 30 });
  });

  test.each((["onboarding", "referral_registration"] as const).flatMap((kind) =>
    (["original", "verification", "missing_enrollment", "source_id", "actor"] as const).map((event) => ({ kind, event }))))("PB-RECOVERY-01: $kind enrollment handles $event using its frozen authority", async ({ kind, event }) => {
    setup({ onboarding: true });
    sqlite.prepare("UPDATE promotion_campaign_revision SET terms=json_set(terms,'$.rules[0].kind',?)").run(kind);
    sqlite.prepare(`INSERT INTO promotion_enrollment ("enrollmentId","userId","campaignId","ruleKey","campaignRevision","sourceKind","sourceId","targetUserId","workspaceId","startsAt","createdAt")
      VALUES ('authority','invitee','campaign','claim',1,?,'registration','referrer','personal-referrer',?,?)`).run(kind, NOW, NOW);
    const input: PromotionClaimInput = { ...command({ user: "invitee", key: "authority" }), enrollmentId: "authority",
      target: { userId: "referrer", workspaceId: "personal-referrer" }, source: { kind, sourceId: "registration" } };
    if (event === "verification") {
      input.source.kind = "verification";
    } else if (event === "missing_enrollment") {
      delete input.enrollmentId;
    } else if (event === "source_id") {
      input.source.sourceId = "unrelated-registration";
    } else if (event === "actor") {
      input.actor.userId = "stranger";
    }
    const result = await createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId }).claim(input);
    const admitted = event === "original" || (kind === "onboarding" && event === "verification");
    if (admitted) {
      const receipt = value(result);
      expect(receipt.claim.target).toEqual({ userId: "referrer", workspaceId: "personal-referrer" });
      expect(sqlite.prepare('SELECT claimId FROM promotion_enrollment').get()?.claimId).toBe(receipt.claim.claimId);
      expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
    } else {
      expect(result).toEqual({ ok: false, error: { code: event === "actor" ? "target_mismatch" : "not_eligible" } });
      expect(sqlite.prepare('SELECT claimId FROM promotion_enrollment').get()?.claimId).toBeNull();
      expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
    }
  });

  test("PB-WELCOME-02: old enrollment retains its revision and full schedule after a new release", async () => {
    setup({ onboarding: true, finite: true });
    sqlite.prepare(`INSERT INTO promotion_enrollment ("enrollmentId","userId","campaignId","ruleKey","campaignRevision","sourceKind","sourceId","targetUserId","workspaceId","startsAt","createdAt")
      VALUES ('old-release','owner','campaign','claim',1,'onboarding','registration','owner','personal-owner',?,?)`).run(NOW, NOW);
    sqlite.exec(`INSERT INTO promotion_campaign_revision SELECT 'new-release',"campaignId",2,
      json_set(terms,'$.rules[0].reward.quantity',9,'$.rules[0].reward.packageRef.id','new-package'),"publishedAt" FROM promotion_campaign_revision;
      UPDATE promotion_campaign SET activeRevision=2,state='ended'`);
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => false, now: () => NOW + 500_000_000, newId: createRandomId });
    const receipt = value(await claims.claim({ ...command({ user: "owner", key: "old-release" }), enrollmentId: "old-release",
      source: { kind: "onboarding", sourceId: "registration" } }));
    expect(receipt.claim.campaignRevision).toBe(1);
    expect(receipt.rewards.map((reward) => ({ packageId: reward.packageRef.id, quantity: reward.quantity, startsAt: reward.startsAt })))
      .toEqual([NOW, NOW + 86_400_000, NOW + 172_800_000].map((startsAt) => ({ packageId: "unit-reward", quantity: 1, startsAt })));
    expect(counts()).toEqual({ claims: 1, rewards: 3, budget: 30 });
  });

  test("PB-REFERRAL-01: same and different keys cannot duplicate the frozen referral source", async () => {
    setup({ onboarding: true });
    sqlite.exec("UPDATE promotion_campaign_revision SET terms=json_set(terms,'$.rules[0].kind','referral_registration')");
    sqlite.prepare(`INSERT INTO promotion_enrollment ("enrollmentId","userId","campaignId","ruleKey","campaignRevision","sourceKind","sourceId","targetUserId","workspaceId","startsAt","createdAt")
      VALUES ('referral','invitee','campaign','claim',1,'referral_registration','registration','referrer','personal-referrer',?,?)`).run(NOW, NOW);
    const input: PromotionClaimInput = { ...command({ user: "invitee", key: "referral" }), enrollmentId: "referral",
      target: { userId: "referrer", workspaceId: "personal-referrer" }, source: { kind: "referral_registration", sourceId: "registration" } };
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
    const same = await Promise.all(Array.from({ length: 4 }, () => claims.claim(input)));
    const original = value(same[0]);
    expect(new Set(same.map((result) => value(result).claim.claimId)).size).toBe(1);
    expect(new Set(same.map((result) => value(result).rewards[0].rewardId)).size).toBe(1);
    const retries = await Promise.all(["other-a", "other-b"].map((requestKey) => claims.claim({ ...input, requestKey })));
    expect(retries).toEqual(Array(2).fill({ ok: false, error: { code: "already_claimed" } }));
    expect(await claims.claim({ ...input, target: { userId: "invitee", workspaceId: "personal-invitee" } })).toEqual({ ok: false, error: { code: "request_conflict" } });
    expect(value(await claims.claim(input))).toEqual({ ...original, replayed: true });
    expect(sqlite.prepare('SELECT claimId FROM promotion_enrollment').get()?.claimId).toBe(original.claim.claimId);
    expect(original.rewards[0].target).toEqual(input.target);
    expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
  });
});
