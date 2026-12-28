import { createD1DiscountResourcesRepo, createD1PromotionClaimsRepo, createD1PromotionCampaignRepo, createD1PromotionCodesRepo, promotionUsageQuery } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
/** @aiPurpose Actual D1 acceptance source for claim uniqueness, atomic caps and zero-row effect gating. */
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { validateCampaignCheckout } from "@xsaas/saas-server/modules/promotion/campaigns/checkout.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { env } from "cloudflare:workers";
import { describe, expect, test } from "vitest";
import { drizzle } from "drizzle-orm/d1";
import { promotionCampaignRevisionTable, promotionCampaignTable, promotionEnrollmentTable, promotionReferralPaymentTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { createPromotionClaimsService } from "@xsaas/saas-server/modules/promotion/claims/service.ts";
import { createPromotionCampaignsService } from "@xsaas/saas-server/modules/promotion/campaigns/index.ts";
import { createPromotionCodesService } from "@xsaas/saas-server/modules/promotion/codes/service.ts";
import { PROMOTION_CHECKOUT_PERIOD_KEY } from "@xsaas/saas-server/modules/promotion/queries/usage.ts";
import type { CampaignTerms, PromotionClaimInput, PromotionFactClaimInput, PromotionResult } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";

const NOW = Date.UTC(2026, 10, 1, 10);

describe("Promotion core real D1 admission", () => {
  test("PB-COMBINED-01: nonnull checkout admissions share campaign caps while no-offer receipts occupy no slot", async () => {
    const fixture = await context({ campaignClaims: 2 });
    const suffix = crypto.randomUUID();
    const insert = 'INSERT INTO promotion_checkout_admission ("admissionId","scopeKey","requestKey","requestPayload",snapshot,"createdAt") VALUES (?,?,?,?,?,?)';
    await env.D1_DB.batch([
      env.D1_DB.prepare(insert).bind(`none-${suffix}`, `none-${suffix}`, "none", "none", null, NOW),
      env.D1_DB.prepare(insert).bind(`discount-${suffix}`, `discount-${suffix}`, "discount", "discount", JSON.stringify({ campaignId: fixture.campaignId, actorId: "buyer" }), NOW),
    ]);
    expect((await fixture.claims.claim(input({ fixture, user: "reward-user", key: `reward-${suffix}` }))).ok).toBe(true);
    expect(await fixture.claims.claim(input({ fixture, user: "other-user", key: `other-${suffix}` }))).toEqual({ ok: false, error: { code: "limit_reached" } });
    const usage = promotionUsageQuery({ campaignIds: [fixture.campaignId], actorUserId: "buyer", periodKey: PROMOTION_CHECKOUT_PERIOD_KEY });
    const counted = await env.D1_DB.prepare(usage.query).bind(...usage.values).first();
    expect(counted).toMatchObject({ campaignClaims: 2, userClaims: 1, userPeriodClaims: 1, budgetUnits: 10 });
    await expectCounts({ fixture, claims: 1, rewards: 1, budget: 10 });
  });

  test("PB-CAMPAIGN-01: same-version campaign publication has one immutable winner and no stale orphan", async () => {
    const fixture = await context({});
    const campaigns = createPromotionCampaignsService({ repo: createD1PromotionCampaignRepo({ db: getDB(), now: Date.now }), now: Date.now, validatePackage: () => true, validateCheckout: (input) => validateCampaignCheckout({ ...input, readResource: createD1DiscountResourcesRepo({ database: (getDB()).$client }).get }) });
    const draft = value(await campaigns.createDraft({ terms: fixture.terms, now: NOW }));
    const results = await Promise.all(Array.from({ length: 3 }, () => campaigns.publish({ campaignId: draft.campaignId, expectedVersion: 1, now: NOW })));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok).every((result) => !result.ok && result.error.code === "revision_conflict")).toBe(true);
    const revisions = await env.D1_DB.prepare('SELECT COUNT(*) AS count FROM promotion_campaign_revision WHERE "campaignId" = ?').bind(draft.campaignId).first<{ count: number }>();
    expect(revisions?.count).toBe(1);
    expect(await campaigns.get({ campaignId: draft.campaignId })).toMatchObject({ activeRevision: 1, draftVersion: 2, state: "draft" });
    const updatedTerms = { ...fixture.terms, name: "A distinct draft" };
    value(await campaigns.updateDraft({ campaignId: draft.campaignId, expectedVersion: 2, terms: updatedTerms, now: NOW + 1 }));
    value(await campaigns.publish({ campaignId: draft.campaignId, expectedVersion: 3, now: NOW + 1 }));
    expect(await campaigns.getRevision({ campaignId: draft.campaignId, revision: 1 })).toMatchObject({ name: fixture.terms.name, revision: 1 });
    expect((await campaigns.listPublished({ now: NOW })).items.some((revision) => revision.campaignId === draft.campaignId)).toBe(false);
    value(await campaigns.setState({ campaignId: draft.campaignId, state: "active", now: NOW + 1 }));
    const visible = (await campaigns.listPublished({ now: NOW + 1 })).items.find((revision) => revision.campaignId === draft.campaignId);
    expect(visible).toMatchObject({ name: updatedTerms.name, revision: 2 });
    expect(visible).not.toHaveProperty("draft");
  });

  test("PB-CAMPAIGN-01: a revision insertion failure rolls the publication pointer and version back", async () => {
    const fixture = await context({});
    const campaigns = createPromotionCampaignsService({ repo: createD1PromotionCampaignRepo({ db: getDB(), now: Date.now }), now: Date.now, validatePackage: () => true, validateCheckout: (input) => validateCampaignCheckout({ ...input, readResource: createD1DiscountResourcesRepo({ database: (getDB()).$client }).get }) });
    const draft = value(await campaigns.createDraft({ terms: fixture.terms, now: NOW }));
    await fixture.db.insert(promotionCampaignRevisionTable).values({ campaignId: draft.campaignId, revision: 1, terms: fixture.terms, publishedAt: NOW });
    await expect(campaigns.publish({ campaignId: draft.campaignId, expectedVersion: 1, now: NOW })).rejects.toThrow();
    expect(await campaigns.get({ campaignId: draft.campaignId })).toMatchObject({ activeRevision: null, draftVersion: 1 });
  });

  test("PB-COMBINED-02: last campaign slot races yield one claim and one reward", async () => {
    const fixture = await context({ campaignClaims: 1 });
    const results = await Promise.all(Array.from({ length: 6 }, (_, index) => fixture.claims.claim(input({ fixture, user: `user-${index}`, key: `request-${index}` }))));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok).every((result) => !result.ok && result.error.code === "limit_reached")).toBe(true);
    await expectCounts({ fixture, claims: 1, rewards: 1, budget: 10 });
  });

  test("PB-RECOVERY-01: same request racing replays original rows; changed parameters conflict", async () => {
    const fixture = await context({});
    const command = input({ fixture, user: "same-user", key: "same-key" });
    const results = await Promise.all(Array.from({ length: 6 }, () => fixture.claims.claim(command)));
    expect(new Set(results.map((result) => value(result).claim.claimId)).size).toBe(1);
    expect(new Set(results.map((result) => value(result).rewards[0].rewardId)).size).toBe(1);
    expect(await fixture.claims.claim({ ...command, periodKey: "changed" })).toEqual({ ok: false, error: { code: "request_conflict" } });
    await expectCounts({ fixture, claims: 1, rewards: 1, budget: 10 });
  });

  test("PB-WELCOME-02: one remaining budget unit is atomically reserved even while rewards remain pending", async () => {
    const fixture = await context({ budgetUnits: 10 });
    const results = await Promise.all(Array.from({ length: 5 }, (_, index) => fixture.claims.claim(input({ fixture, user: `budget-user-${index}`, key: `budget-request-${index}` }))));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok).every((result) => !result.ok && result.error.code === "budget_exhausted")).toBe(true);
    await expectCounts({ fixture, claims: 1, rewards: 1, budget: 10 });
  });

  test("PB-COMBINED-02: per-user and per-period caps are not bypassed with different requests", async () => {
    const fixture = await context({ userClaims: 2, userPeriodClaims: 1, extraRule: true });
    const command = input({ fixture, user: "capped", key: "first" });
    expect((await fixture.claims.claim(command)).ok).toBe(true);
    expect(await fixture.claims.claim({ ...command, source: { kind: "check_in", sourceId: "other-source" }, requestKey: "other" })).toEqual({ ok: false, error: { code: "already_claimed" } });
    expect(await fixture.claims.claim({ ...command, ruleKey: "another", source: { kind: "check_in", sourceId: "another-rule" }, requestKey: "another-rule" })).toEqual({ ok: false, error: { code: "limit_reached" } });
    expect((await fixture.claims.claim({ ...command, periodKey: "next", requestKey: "next", source: { kind: "check_in", sourceId: "next-source" } })).ok).toBe(true);
    expect(await fixture.claims.claim({ ...command, periodKey: "third", requestKey: "third", source: { kind: "check_in", sourceId: "third-source" } })).toEqual({ ok: false, error: { code: "limit_reached" } });
    await expectCounts({ fixture, claims: 2, rewards: 2, budget: 20 });
  });

  test("PB-CHECKIN-01: a new revision cannot reopen the same natural-day claim", async () => {
    const fixture = await context({});
    const command = input({ fixture, user: "revision-user", key: "revision-first" });
    expect((await fixture.claims.claim(command)).ok).toBe(true);
    await fixture.db.insert(promotionCampaignRevisionTable).values({ campaignId: fixture.campaignId, revision: 2, terms: fixture.terms, publishedAt: NOW + 1 });
    await env.D1_DB.prepare('UPDATE promotion_campaign SET "activeRevision" = 2 WHERE "campaignId" = ?').bind(fixture.campaignId).run();
    expect(await fixture.claims.claim({ ...command, requestKey: "revision-second" })).toEqual({ ok: false, error: { code: "already_claimed" } });
    await expectCounts({ fixture, claims: 1, rewards: 1, budget: 10 });
  });

  test("PB-CHECKIN-01: rolling first/successor races serialize and stale predecessor writes no effects", async () => {
    const fixture = await context({ rolling: true });
    const base = input({ fixture, user: "rolling-user", key: "rolling-first" });
    const command = { ...base, previousClaimId: null, periodKey: "rolling:first" };
    const first = await Promise.all(Array.from({ length: 4 }, () => fixture.claims.claim(command)));
    const priorId = value(first[0]).claim.claimId;
    expect(new Set(first.map((result) => value(result).claim.claimId)).size).toBe(1);
    expect(await fixture.claims.claim({ ...command, requestKey: "too-early", periodKey: `rolling:${priorId}`, previousClaimId: priorId, now: NOW + 1000 })).toEqual({ ok: false, error: { code: "not_started", retryAt: NOW + 3_600_000 } });
    const next = { ...base, requestKey: "rolling-next", periodKey: `rolling:${priorId}`, previousClaimId: priorId, now: NOW + 3_600_000 };
    const successors = await Promise.all(Array.from({ length: 4 }, () => fixture.claims.claim(next)));
    expect(new Set(successors.map((result) => value(result).claim.claimId)).size).toBe(1);
    expect(await fixture.claims.claim({ ...next, requestKey: "stale", periodKey: "stale-period", now: NOW + 7_200_000 })).toEqual({ ok: false, error: { code: "already_claimed" } });
    await expectCounts({ fixture, claims: 2, rewards: 2, budget: 20 });
  });

  test("PB-WELCOME-02: finite promises reserve all occurrences together and replay survives closed admissions", async () => {
    const fixture = await context({ finite: true, budgetUnits: 30 });
    const command = input({ fixture, user: "promise-user", key: "promise-key" });
    const receipt = value(await fixture.claims.claim(command));
    expect(receipt.rewards.map((reward) => reward.startsAt)).toEqual([NOW, NOW + 86_400_000, NOW + 172_800_000]);
    await env.D1_DB.prepare("UPDATE promotion_campaign SET state = 'ended' WHERE \"campaignId\" = ?").bind(fixture.campaignId).run();
    const closed = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: env.D1_DB.withSession("first-primary") }), admissionsEnabled: () => false, now: () => NOW + 99_000_000, newId: createRandomId });
    const replay = value(await closed.claim(command));
    expect(replay.replayed).toBe(true);
    expect(replay.rewards.map((reward) => reward.rewardId)).toEqual(receipt.rewards.map((reward) => reward.rewardId));
    await expectCounts({ fixture, claims: 1, rewards: 3, budget: 30 });
  });

  test("PB-RECOVERY-01: a frozen enrollment recovers through activity end/disable and atomically stores its claim link", async () => {
    const fixture = await context({ onboarding: true, finite: true });
    const [enrollment] = await fixture.db.insert(promotionEnrollmentTable).values({
      userId: "enrolled-user", campaignId: fixture.campaignId, campaignRevision: 1, ruleKey: "claim",
      sourceKind: "onboarding", sourceId: "registration", targetUserId: "enrolled-user", workspaceId: "personal-enrolled-user",
      startsAt: NOW, paymentsUntil: null, claimId: null, rejectionCode: null, createdAt: NOW,
    }).returning();
    await env.D1_DB.prepare("UPDATE promotion_campaign SET state='ended' WHERE \"campaignId\"=?").bind(fixture.campaignId).run();
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: env.D1_DB.withSession("first-primary") }), admissionsEnabled: () => false, now: () => NOW + 99_000_000, newId: createRandomId });
    const receipt = value(await claims.claim({ ...input({ fixture, user: "enrolled-user", key: "enrolled" }),
      enrollmentId: enrollment.enrollmentId, source: { kind: "onboarding", sourceId: "registration" }, periodKey: "registration" }));
    expect(receipt.rewards[0].startsAt).toBe(NOW);
    const linked = await env.D1_DB.prepare('SELECT "claimId" FROM promotion_enrollment WHERE "enrollmentId"=?').bind(enrollment.enrollmentId).first<{ claimId: string }>();
    expect(linked?.claimId).toBe(receipt.claim.claimId);
    await expectCounts({ fixture, claims: 1, rewards: 3, budget: 30 });
  });

  test("PB-WELCOME-02: a later reward failure rolls back the whole finite promise and enrollment link", async () => {
    const fixture = await context({ onboarding: true, finite: true });
    const [enrollment] = await fixture.db.insert(promotionEnrollmentTable).values({
      userId: "rollback-user", campaignId: fixture.campaignId, campaignRevision: 1, ruleKey: "claim",
      sourceKind: "onboarding", sourceId: "registration", targetUserId: "rollback-user", workspaceId: "personal-rollback-user",
      startsAt: NOW, paymentsUntil: null, claimId: null, rejectionCode: null, createdAt: NOW,
    }).returning();
    const trigger = `core_rollback_${crypto.randomUUID().replaceAll("-", "")}`;
    await env.D1_DB.prepare(`CREATE TRIGGER "${trigger}" BEFORE INSERT ON promotion_reward
      WHEN NEW."campaignId"='${fixture.campaignId}' AND NEW.occurrence=2
      BEGIN SELECT RAISE(ABORT,'injected_later_reward_failure'); END`).run();
    const command = { ...input({ fixture, user: "rollback-user", key: `rollback-${fixture.campaignId}` }),
      enrollmentId: enrollment.enrollmentId, source: { kind: "onboarding" as const, sourceId: "registration" } };
    try {
      await expect(fixture.claims.claim(command)).rejects.toThrow("injected_later_reward_failure");
      await expectCounts({ fixture, claims: 0, rewards: 0, budget: 0 });
      expect(await env.D1_DB.prepare('SELECT "claimId" FROM promotion_enrollment WHERE "enrollmentId"=?').bind(enrollment.enrollmentId).first()).toEqual({ claimId: null });
    } finally {
      await env.D1_DB.prepare(`DROP TRIGGER "${trigger}"`).run();
    }
    const receipt = value(await fixture.claims.claim(command));
    expect(await env.D1_DB.prepare('SELECT "claimId" FROM promotion_enrollment WHERE "enrollmentId"=?').bind(enrollment.enrollmentId).first()).toEqual({ claimId: receipt.claim.claimId });
    await expectCounts({ fixture, claims: 1, rewards: 3, budget: 30 });
  });

  test.each(["review", "partial_refund"] as const)("PB-REBATE-01 / PB-REFUND-01: a durable %s arriving after payment preflight invalidates stale authorization", async (event) => {
    const { fixture, command, receipt } = await paymentContext();
    const database = beforeFirstBatch(async () => {
      receipt.version = 2;
      if (event === "review") {
        receipt.decision = { status: "review", code: "unknown_amount" };
      } else if (receipt.decision.status === "eligible") {
        receipt.decision.award.retainedQuantity = 1;
        receipt.decision.award.revokeQuantity = 1;
      }
      await env.D1_DB.prepare('UPDATE promotion_referral_payment SET receipt=?,version=2 WHERE identity=?').bind(JSON.stringify(receipt), receipt.identity).run();
    });
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: database.withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW + 600_000, newId: createRandomId });
    expect(await claims.claimFromFact(command)).toEqual({ ok: false, error: { code: "revision_conflict" } });
    await expectCounts({ fixture, claims: 0, rewards: 0, budget: 0 });
    const recovery = await claims.claimFromFact({ ...command, factAuthorization: { ...command.factAuthorization, receiptVersion: 2 } });
    if (event === "review") {
      expect(recovery).toEqual({ ok: false, error: { code: "revision_conflict" } });
    } else {
      const reward = value(recovery).rewards[0];
      expect(reward.status).toBe("blocked");
      expect(await env.D1_DB.prepare('SELECT status,"lastError","nextAttemptAt" FROM promotion_reward WHERE "rewardId"=?').bind(reward.rewardId).first()).toEqual({ status: "blocked", lastError: "source_hold_pending", nextAttemptAt: NOW + 600_000 });
      await expectCounts({ fixture, claims: 1, rewards: 1, budget: 10 });
    }
  });

  test("PB-REDEEM-01: code batch aggregate cap is atomic across different codes and accepted requests replay after disable", async () => {
    const fixture = await context({ redemption: true });
    const codes = createPromotionCodesService({ repo: createD1PromotionCodesRepo({ database: env.D1_DB.withSession("first-primary"), now: Date.now }), claims: fixture.claims, now: Date.now, newId: createRandomId });
    const issued = value(await codes.createBatch({ actorUserId: "staff", command: { requestKey: crypto.randomUUID(), campaignId: fixture.campaignId, ruleKey: "claim", label: "D1 codes", count: 2,
      batchMaximumClaims: 1, maximumClaims: 5, maximumUserClaims: 5, startsAt: NOW, endsAt: NOW + 10_000, now: NOW } }));
    const commands = issued.codes.map((code, index) => ({ actor: input({ fixture, user: `code-user-${index}`, key: "unused" }).actor,
      code: code.code, requestKey: `code-key-${index}`, now: NOW }));
    const results = await Promise.all(commands.map((command) => codes.redeem(command)));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    const accepted = results.findIndex((result) => result.ok);
    value(await codes.disableBatch({ batchId: issued.batch.batchId, now: NOW + 1 }));
    const replay = value(await codes.redeem(commands[accepted]));
    expect(replay.replayed).toBe(true);
    await expectCounts({ fixture, claims: 1, rewards: 1, budget: 10 });
  });

  test.each(["user", "code", "batch"] as const)("PB-REDEEM-01: same-key recovery and N-1/N/N+1 contention preserve the %s allowance", async (scope) => {
    const limit = 3;
    const fixture = await context({ redemption: true });
    const codes = createPromotionCodesService({ repo: createD1PromotionCodesRepo({ database: env.D1_DB.withSession("first-primary"), now: Date.now }), claims: fixture.claims, now: Date.now, newId: createRandomId });
    const issued = value(await codes.createBatch({ actorUserId: "staff", command: { requestKey: crypto.randomUUID(), campaignId: fixture.campaignId, ruleKey: "claim", label: "Limited codes", count: 2,
      batchMaximumClaims: scope === "batch" ? limit : 20, maximumClaims: scope === "code" ? limit : 10,
      maximumUserClaims: scope === "batch" ? 10 : limit, startsAt: NOW, endsAt: NOW + 10_000, now: NOW } }));
    const owner = input({ fixture, user: `limited-${scope}`, key: "unused" }).actor;
    const original = { actor: owner, code: issued.codes[0].code, requestKey: `original-${fixture.campaignId}`, now: NOW };
    const repeated = await Promise.all(Array.from({ length: 6 }, () => codes.redeem(original)));
    const first = value(repeated[0]);
    expect(new Set(repeated.map((result) => value(result).claim.claimId)).size).toBe(1);
    expect(new Set(repeated.map((result) => value(result).rewards[0].rewardId)).size).toBe(1);
    await expectCounts({ fixture, claims: 1, rewards: 1, budget: 10 });
    function attempt(index: number) {
      return { ...original, requestKey: `attempt-${index}-${fixture.campaignId}`,
        actor: scope === "code" ? input({ fixture, user: `limited-code-${index}`, key: "unused" }).actor : owner,
        code: issued.codes[scope === "batch" ? index % issued.codes.length : 0].code };
    }
    const second = value(await codes.redeem(attempt(1)));
    await expectCounts({ fixture, claims: limit - 1, rewards: limit - 1, budget: 10 * (limit - 1) });
    const contenders = [attempt(2), attempt(3)];
    const results = await Promise.all(contenders.map((command) => codes.redeem(command)));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: { code: "limit_reached" } }]);
    await expectCounts({ fixture, claims: limit, rewards: limit, budget: 10 * limit });
    expect(value(await codes.redeem(original))).toEqual({ ...first, replayed: true });
    expect(value(await codes.redeem(attempt(1)))).toEqual({ ...second, replayed: true });
    const winner = results.findIndex((result) => result.ok);
    expect(value(await codes.redeem(contenders[winner]))).toEqual({ ...value(results[winner]), replayed: true });
    expect(await codes.redeem({ ...original, code: issued.codes[1].code })).toEqual({ ok: false, error: { code: "request_conflict" } });
    expect(await codes.redeem(attempt(4))).toEqual({ ok: false, error: { code: "limit_reached" } });
    await expectCounts({ fixture, claims: limit, rewards: limit, budget: 10 * limit });
  });

  test("PB-REFERRAL-01: frozen referral source survives same-key and different-key contention without duplicate benefits", async () => {
    const fixture = await context({ referralRegistration: true });
    const [enrollment] = await fixture.db.insert(promotionEnrollmentTable).values({
      userId: "referral-invitee", campaignId: fixture.campaignId, campaignRevision: 1, ruleKey: "claim",
      sourceKind: "referral_registration", sourceId: "registration", targetUserId: "fixed-referrer", workspaceId: "personal-fixed-referrer",
      startsAt: NOW, paymentsUntil: null, claimId: null, rejectionCode: null, createdAt: NOW,
    }).returning();
    const command: PromotionClaimInput = { ...input({ fixture, user: "referral-invitee", key: `referral-${fixture.campaignId}` }),
      enrollmentId: enrollment.enrollmentId, source: { kind: "referral_registration", sourceId: "registration" },
      target: { userId: "fixed-referrer", workspaceId: "personal-fixed-referrer" } };
    const repeated = await Promise.all(Array.from({ length: 4 }, () => fixture.claims.claim(command)));
    const first = value(repeated[0]);
    expect(new Set(repeated.map((result) => value(result).claim.claimId)).size).toBe(1);
    expect(new Set(repeated.map((result) => value(result).rewards[0].rewardId)).size).toBe(1);
    const different = await Promise.all(["a", "b"].map((suffix) => fixture.claims.claim({ ...command, requestKey: `different-${suffix}-${fixture.campaignId}` })));
    expect(different).toEqual(Array(2).fill({ ok: false, error: { code: "already_claimed" } }));
    expect(await fixture.claims.claim({ ...command, target: { userId: "referral-invitee", workspaceId: "personal-referral-invitee" } }))
      .toEqual({ ok: false, error: { code: "request_conflict" } });
    expect(value(await fixture.claims.claim(command))).toEqual({ ...first, replayed: true });
    expect(first.rewards[0].target).toEqual(command.target);
    expect(await env.D1_DB.prepare('SELECT "claimId" FROM promotion_enrollment WHERE "enrollmentId"=?').bind(enrollment.enrollmentId).first())
      .toEqual({ claimId: first.claim.claimId });
    await expectCounts({ fixture, claims: 1, rewards: 1, budget: 10 });
  });
});

async function context({ campaignClaims = 100, userClaims = 100, userPeriodClaims = 100, budgetUnits = 1000, rolling = false, finite = false, onboarding = false, redemption = false, payment = false, referralRegistration = false, extraRule = false }: {
  campaignClaims?: number; userClaims?: number; userPeriodClaims?: number; budgetUnits?: number; rolling?: boolean; finite?: boolean; onboarding?: boolean; redemption?: boolean; payment?: boolean; referralRegistration?: boolean; extraRule?: boolean;
}) {
  const db = drizzle(env.D1_DB);
  const terms: CampaignTerms = { name: "Core D1 acceptance", startsAt: NOW - 1000, endsAt: NOW + 400_000_000,
    limits: { campaignClaims, userClaims, userPeriodClaims, budgetUnits },
    rules: [{ key: "claim", kind: payment ? "referral_payment" : referralRegistration ? "referral_registration" : onboarding ? "onboarding" : redemption ? "redeem_package" : "check_in", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: false,
      ...(!payment && !referralRegistration && !onboarding && !redemption ? { checkIn: rolling ? { kind: "rolling" as const, intervalSeconds: 3600 } : { kind: "calendar_day" as const, timeZone: "UTC" } } : {}),
      ...(payment ? { referralPayment: { firstPayments: 3, paymentWindowSeconds: 3600, waitingSeconds: 30, combinesWithDiscount: true,
        productRefs: [{ id: "integration-product", revision: 1 }], reward: { kind: "fixed_package" as const,
          terms: { packageRef: { id: "integration-reward", revision: 1 }, quantity: 2, budgetUnits: 10, delaySeconds: 0, validitySeconds: 604_800 } } } } : {}),
      reward: { packageRef: { id: "integration-reward", revision: 1 }, quantity: 1, budgetUnits: 10, delaySeconds: 0, validitySeconds: 604_800 },
      ...(finite ? { schedule: { interval: "day" as const, every: 1, occurrences: 3 } } : {}) }] };
  if (extraRule) {
    terms.rules.push({ ...terms.rules[0], key: "another" });
  }
  const [campaign] = await db.insert(promotionCampaignTable).values({ state: "active", draft: terms, draftVersion: 1, activeRevision: 1, createdAt: NOW, updatedAt: NOW }).returning();
  await db.insert(promotionCampaignRevisionTable).values({ campaignId: campaign.campaignId, revision: 1, terms, publishedAt: NOW });
  const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: env.D1_DB.withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
  return { db, campaignId: campaign.campaignId, claims, terms };
}

async function paymentContext() {
  const fixture = await context({ payment: true });
  const identity = crypto.randomUUID();
  const canonicalPaymentId = `payment-${identity}`;
  const [enrollment] = await fixture.db.insert(promotionEnrollmentTable).values({
    userId: "buyer", campaignId: fixture.campaignId, campaignRevision: 1, ruleKey: "claim", sourceKind: "referral_registration",
    sourceId: "registration", targetUserId: "referrer", workspaceId: "personal-referrer", startsAt: NOW,
    paymentsUntil: NOW + 3_600_000, claimId: null, rejectionCode: null, createdAt: NOW,
  }).returning();
  const reward = { packageRef: { id: "integration-reward", revision: 1 }, quantity: 2, budgetUnits: 10, delaySeconds: 30, validitySeconds: 604_800 };
  const award = { identity, canonicalPaymentId, ordinal: 1, evidenceId: `evidence-${identity}`, originalEligibleMinor: 100,
    refundedEligibleMinor: 0, originalQuantity: 2, retainedQuantity: 2, revokeQuantity: 0, terms: reward, availableAt: NOW + 630_000 };
  const receipt: ReferralPaymentReceipt = { identity, canonicalPaymentId, enrollment: {
    enrollmentId: enrollment.enrollmentId, campaignId: fixture.campaignId, campaignRevision: 1, ruleKey: "claim",
    buyerUserId: "buyer", buyerWorkspaceId: "personal-buyer", target: { userId: "referrer", workspaceId: "personal-referrer" },
    startsAt: NOW, paymentsUntil: NOW + 3_600_000, providerScope: { provider: "stripe", accountId: "test-account", mode: "test" },
    registeredAt: NOW - 1000, rule: fixture.terms.rules[0].referralPayment!,
  }, decision: { status: "eligible", award }, originalAward: award, cumulativeRevokeQuantity: 0, admissionFailure: null,
    admissionAttempted: true, rewardId: null, reversalStatus: "none", createdAt: NOW, updatedAt: NOW, version: 1 };
  const [stored] = await fixture.db.insert(promotionReferralPaymentTable).values({ identity, enrollmentId: enrollment.enrollmentId,
    buyerUserId: "buyer", canonicalPaymentId, receipt, version: 1, createdAt: NOW, updatedAt: NOW }).returning();
  const command: PromotionFactClaimInput = { ...input({ fixture, user: "buyer", key: `referral-payment:${stored.id}` }),
    enrollmentId: enrollment.enrollmentId, target: receipt.enrollment.target, source: { kind: "payment", sourceId: canonicalPaymentId },
    sourceOccurredAt: NOW + 600_000, reward, factAuthorization: { receiptIdentity: identity, receiptVersion: 1 } };
  return { fixture, command, receipt };
}

function beforeFirstBatch(effect: () => Promise<void>): D1Database {
  let pending = true;
  return {
    prepare: env.D1_DB.prepare.bind(env.D1_DB), batch: env.D1_DB.batch.bind(env.D1_DB),
    exec: env.D1_DB.exec.bind(env.D1_DB), dump: env.D1_DB.dump.bind(env.D1_DB),
    withSession() {
      const session = env.D1_DB.withSession("first-primary");
      return {
        prepare: session.prepare.bind(session), getBookmark: session.getBookmark.bind(session),
        async batch<T>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
          if (pending) {
            pending = false;
            await effect();
          }
          return session.batch<T>(statements);
        },
      };
    },
  };
}

function input({ fixture, user, key }: { fixture: { campaignId: string }; user: string; key: string }): PromotionClaimInput {
  return { actor: { userId: user, personalWorkspaceId: `personal-${user}`, verified: true, suspended: false },
    target: { userId: user, workspaceId: `personal-${user}` }, campaignId: fixture.campaignId, ruleKey: "claim",
    source: { kind: "check_in", sourceId: key }, requestKey: key, periodKey: "day:2026-11-01" };
}

function value<T>(result: PromotionResult<T>): T {
  if (!result.ok) {
    throw new Error(`Unexpected refusal: ${result.error.code}`);
  }
  return result.value;
}

async function expectCounts({ fixture, claims, rewards, budget }: { fixture: { campaignId: string }; claims: number; rewards: number; budget: number }): Promise<void> {
  const facts = await env.D1_DB.prepare(`SELECT COUNT(*) AS count, COALESCE(SUM("budgetUnits"),0) AS budget FROM promotion_claim WHERE "campaignId" = ?`).bind(fixture.campaignId).first<{ count: number; budget: number }>();
  const effects = await env.D1_DB.prepare('SELECT COUNT(*) AS count FROM promotion_reward WHERE "campaignId" = ?').bind(fixture.campaignId).first<{ count: number }>();
  expect(facts).toEqual({ count: claims, budget });
  expect(effects?.count).toBe(rewards);
}
