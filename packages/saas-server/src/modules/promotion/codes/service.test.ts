import { createD1DiscountResourcesRepo, createD1PromotionCampaignRepo, createD1PromotionCodesRepo, createD1PromotionClaimsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
/** @aiPurpose Exercise native issuance, disabling and Codes-to-Claims receipt persistence with production SQL. */
import { validateCampaignCheckout } from "@xsaas/saas-server/modules/promotion/campaigns/checkout.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPromotionCampaignsService } from "../campaigns/index";
import { campaignTerms, createTestDatabase, resultValue } from "@xsaas/app/tests/fixtures/promotion-campaigns.ts";
import { createPromotionClaimsService } from "../claims/service";
import { createPromotionCheckInsService } from "../check-ins/service";
import { createPromotionCodesService } from "./service";
import type { CampaignTerms, PromotionActor } from "../contracts";
import type { CreatePromotionCodeBatchInput, PromotionCodeBatchReceipt } from "./contracts";
import { MAX_PROMOTION_CODE_BATCH_SIZE } from "@xsaas/saas-server/modules/promotion/schemas/code.ts";

vi.mock("server-only", () => ({}));

const NOW = 5000;
const ACTOR: PromotionActor = { userId: "member", verified: true, suspended: false, personalWorkspaceId: "personal-member" };
let storage: ReturnType<typeof createTestDatabase>;
let campaigns: ReturnType<typeof createPromotionCampaignsService>;
let codes: ReturnType<typeof createPromotionCodesService>;
let claims: ReturnType<typeof createPromotionClaimsService>;
let enabled: boolean;

beforeEach(() => {
  storage = createTestDatabase();
  enabled = true;
  campaigns = createPromotionCampaignsService({ repo: createD1PromotionCampaignRepo({ db: storage.db, now: Date.now }), now: Date.now, validateCheckout: (input) => validateCampaignCheckout({ ...input, readResource: createD1DiscountResourcesRepo({ database: storage.database.withSession("first-primary") }).get }), validatePackage: () => true });
  claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: storage.database.withSession("first-primary") }), admissionsEnabled: () => enabled, now: () => NOW, newId: createRandomId });
  codes = createPromotionCodesService({ repo: createD1PromotionCodesRepo({ database: storage.database.withSession("first-primary"), now: Date.now }), claims, now: Date.now, newId: createRandomId });
});
afterEach(() => storage.sqlite.close());

describe.each(["redeem_package", "check_in"] as const)("trusted registration conditions through %s", (kind) => {
  it.each([
    { registeredAt: undefined, eligible: false },
    { registeredAt: 999, eligible: false },
    { registeredAt: 1000, eligible: true },
    { registeredAt: 1999, eligible: true },
    { registeredAt: 2000, eligible: false },
  ])("published interval [1000,2000) evaluates account fact $registeredAt", async ({ registeredAt, eligible }) => {
    const terms = campaignTerms();
    terms.rules[0].kind = kind;
    terms.rules[0].conditions = { ...terms.rules[0].conditions, registeredAfter: 1000, registeredBefore: 2000 };
    if (kind === "check_in") {
      terms.rules[0].checkIn = { kind: "calendar_day", timeZone: "UTC" };
    }
    const campaignId = await publishedCampaign(terms);
    const actor = { ...ACTOR, registeredAt };
    const checkIns = createPromotionCheckInsService({ campaigns, claims, now: () => NOW });
    const code = kind === "redeem_package" ? resultValue(await issueBatch(batchInput(campaignId))).codes[0].code : "";
    const input = { actor, campaignId, ruleKey: "redeem", now: NOW };
    const preview = kind === "check_in" ? await checkIns.getStatus(input) : await codes.preview({ actor, code, now: NOW });
    expect(preview).toMatchObject({ ok: true, value: { eligible } });
    const admitted = kind === "check_in" ? await checkIns.claim(input) : await codes.redeem({ actor, code, requestKey: "registration", now: NOW });
    if (eligible) {
      expect(admitted).toMatchObject({ ok: true, value: { replayed: false } });
      expectCounts({ claims: 1, rewards: 1, budget: 2 });
    } else {
      expect(admitted).toEqual({ ok: false, error: { code: "not_eligible" } });
      expectCounts({ claims: 0, rewards: 0, budget: 0 });
    }
  });

  it("an old receipt replays after the actor gains a registration fact", async () => {
    const terms = campaignTerms();
    terms.rules[0].kind = kind;
    if (kind === "check_in") {
      terms.rules[0].checkIn = { kind: "calendar_day", timeZone: "UTC" };
    }
    const campaignId = await publishedCampaign(terms);
    const checkIns = createPromotionCheckInsService({ campaigns, claims, now: () => NOW });
    const code = kind === "redeem_package" ? resultValue(await issueBatch(batchInput(campaignId))).codes[0].code : "";
    const input = { actor: ACTOR, campaignId, ruleKey: "redeem", now: NOW };
    const original = resultValue(kind === "check_in" ? await checkIns.claim(input) : await codes.redeem({ actor: ACTOR, code, requestKey: "legacy", now: NOW }));
    const actor = { ...ACTOR, registeredAt: 1000 };
    enabled = false;
    const replay = resultValue(kind === "check_in" ? await checkIns.claim({ ...input, actor }) : await codes.redeem({ actor, code, requestKey: "legacy", now: NOW }));
    expect(replay).toEqual({ ...original, replayed: true });
    expectCounts({ claims: 1, rewards: 1, budget: 2 });
  });
});

it("legacy product conditions remain readable and fail closed until explicitly removed from a new revision", async () => {
  const terms = campaignTerms();
  terms.rules[0].conditions.productRefs = [{ id: "unavailable-purchase", revision: 1 }];
  const draft = resultValue(await campaigns.createDraft({ terms, now: 1000 }));
  expect(await campaigns.publish({ campaignId: draft.campaignId, expectedVersion: draft.draftVersion, now: 2000 }))
    .toEqual({ ok: false, error: { code: "invalid_input" } });
  expect((await campaigns.get({ campaignId: draft.campaignId }))?.activeRevision).toBeNull();
  const store = createD1PromotionCampaignRepo({ db: storage.db, now: Date.now });
  // Seed an immutable revision written before publication support checks existed.
  expect(await store.publish({ campaignId: draft.campaignId, expectedVersion: draft.draftVersion, revision: 1, terms, now: 2000 })).toBeTruthy();
  const active = resultValue(await campaigns.setState({ campaignId: draft.campaignId, state: "active", now: 3000 }));
  const oldRevision = await campaigns.getRevision({ campaignId: draft.campaignId, revision: 1 });
  expect(oldRevision?.rules[0].conditions.productRefs).toEqual(terms.rules[0].conditions.productRefs);
  const code = resultValue(await issueBatch(batchInput(draft.campaignId))).codes[0].code;
  expect(await codes.redeem({ actor: ACTOR, code, requestKey: "legacy-product", now: NOW }))
    .toEqual({ ok: false, error: { code: "not_eligible" } });
  expectCounts({ claims: 0, rewards: 0, budget: 0 });
  const corrected = campaignTerms();
  const updated = resultValue(await campaigns.updateDraft({ campaignId: draft.campaignId, expectedVersion: active.draftVersion, terms: corrected, now: 4000 }));
  resultValue(await campaigns.publish({ campaignId: draft.campaignId, expectedVersion: updated.draftVersion, now: 4500 }));
  expect(await campaigns.getRevision({ campaignId: draft.campaignId, revision: 1 })).toEqual(oldRevision);
  expect(await codes.redeem({ actor: ACTOR, code, requestKey: "legacy-product", now: NOW })).toMatchObject({ ok: true, value: { claim: { campaignRevision: 2 } } });
  expectCounts({ claims: 1, rewards: 1, budget: 2 });
});

describe("PB-REDEEM-01: code batch persistence", () => {
  it("persists 100 distinct codes while paused, with recoverable tied-time pagination", async () => {
    const campaignId = await publishedCampaign();
    resultValue(await campaigns.setState({ campaignId, state: "paused", now: 2000 }));
    const receipt = resultValue(await issueBatch({ ...batchInput(campaignId), count: MAX_PROMOTION_CODE_BATCH_SIZE, now: 2000 }));
    expect(receipt.codes).toHaveLength(MAX_PROMOTION_CODE_BATCH_SIZE);
    expect(new Set(receipt.codes.map((code) => code.code)).size).toBe(MAX_PROMOTION_CODE_BATCH_SIZE);
    expect(new Set(receipt.codes.map((code) => code.codeId)).size).toBe(MAX_PROMOTION_CODE_BATCH_SIZE);
    expect(receipt.batch.maximumClaims).toBe(20);
    expect(await codes.getBatch({ batchId: receipt.batch.batchId })).toEqual(receipt.batch);
    expect(await codes.getCode({ codeId: receipt.codes[0].codeId })).toEqual(receipt.codes[0]);
    const exported = [];
    let cursor: string | undefined;
    do {
      const page = await codes.listCodes({ batchId: receipt.batch.batchId, campaignId, page: { limit: 17, cursor } });
      exported.push(...page.items);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(exported.map((code) => code.codeId)).toEqual(receipt.codes.map((code) => code.codeId).sort().reverse());
    expect((await codes.listCodes({ batchId: "missing" })).items).toEqual([]);
    expect((await codes.listBatches({ campaignId: "missing" })).items).toEqual([]);
    expect(await codes.redeem({ actor: ACTOR, code: receipt.codes[0].code, requestKey: "paused", now: NOW }))
      .toEqual({ ok: false, error: { code: "not_active" } });
    expectCounts({ claims: 0, rewards: 0, budget: 0 });
  });

  it("a failed later code insert rolls back the entire batch, including earlier codes", async () => {
    const campaignId = await publishedCampaign();
    storage.sqlite.exec("CREATE TRIGGER fail_second_code BEFORE INSERT ON promotion_code WHEN (SELECT count(*) FROM promotion_code) = 1 BEGIN SELECT RAISE(ABORT, 'code_insert_failed'); END");
    await expect(issueBatch({ ...batchInput(campaignId), count: 3 })).rejects.toThrow("code_insert_failed");
    expect(storage.sqlite.prepare("SELECT count(*) AS count FROM promotion_code_batch").get()?.count).toBe(0);
    expect(storage.sqlite.prepare("SELECT count(*) AS count FROM promotion_code").get()?.count).toBe(0);
    expect((await codes.listBatches({ campaignId })).items).toEqual([]);
  });

  it("paginates batches by stable identity and preserves campaign filters", async () => {
    const campaignId = await publishedCampaign();
    const otherCampaignId = await publishedCampaign();
    const receipts = [];
    for (let index = 0; index < 3; index++) {
      receipts.push(resultValue(await issueBatch(batchInput(campaignId))));
    }
    resultValue(await issueBatch(batchInput(otherCampaignId)));
    const first = await codes.listBatches({ campaignId, page: { limit: 2 } });
    const second = await codes.listBatches({ campaignId, page: { limit: 2, cursor: first.nextCursor! } });
    expect([...first.items, ...second.items].map((batch) => batch.batchId))
      .toEqual(receipts.map((receipt) => receipt.batch.batchId).sort().reverse());
    expect(second.nextCursor).toBeNull();
    expect((await codes.listCodes({ campaignId })).items).toHaveLength(6);
    expect((await codes.listCodes({ campaignId, batchId: receipts[0].batch.batchId })).items).toHaveLength(2);
  });

  it.each(["code", "batch"] as const)("disabling a %s preserves its first timestamp and historical members", async (subject) => {
    const receipt = await issued();
    const code = receipt.codes[0];
    if (subject === "code") {
      const first = resultValue(await codes.disableCode({ codeId: code.codeId, now: 6000 }));
      expect(first).toEqual({ ...code, disabledAt: 6000 });
      expect(resultValue(await codes.disableCode({ codeId: code.codeId, now: 7000 }))).toEqual(first);
      expect(await codes.getCode({ codeId: receipt.codes[1].codeId })).toEqual(receipt.codes[1]);
      expect(await codes.getBatch({ batchId: receipt.batch.batchId })).toEqual(receipt.batch);
    } else {
      const first = resultValue(await codes.disableBatch({ batchId: receipt.batch.batchId, now: 6000 }));
      expect(first).toEqual({ ...receipt.batch, disabledAt: 6000 });
      expect(resultValue(await codes.disableBatch({ batchId: receipt.batch.batchId, now: 7000 }))).toEqual(first);
      expect(await codes.getCode({ codeId: code.codeId })).toEqual(code);
    }
    expect((await codes.listCodes({ batchId: receipt.batch.batchId })).items).toHaveLength(receipt.batch.count);
    expect(await codes.disableCode({ codeId: "missing", now: 6000 })).toEqual({ ok: false, error: { code: "not_found" } });
    expect(await codes.disableBatch({ batchId: "missing", now: 6000 })).toEqual({ ok: false, error: { code: "not_found" } });
  });
});

describe("PB-REDEEM-01: redemption lifecycle and receipt recovery", () => {
  it.each([
    { now: 3999, failure: { code: "not_started", retryAt: 4000 } },
    { now: 4000, failure: null }, { now: 8999, failure: null },
    { now: 9000, failure: { code: "ended" } },
  ])("preview and redemption agree at the code window boundary $now", async ({ now, failure }) => {
    const receipt = await issued();
    const input = { actor: ACTOR, code: receipt.codes[0].code, now };
    const preview = await codes.preview(input);
    expectCounts({ claims: 0, rewards: 0, budget: 0 });
    if (failure) {
      expect(preview).toEqual({ ok: false, error: failure });
      expect(await codes.redeem({ ...input, requestKey: "window" })).toEqual(preview);
      expectCounts({ claims: 0, rewards: 0, budget: 0 });
    } else {
      expect(resultValue(preview).eligible).toBe(true);
      const accepted = resultValue(await codes.redeem({ ...input, requestKey: "window" }));
      expect(accepted.claim.createdAt).toBe(now);
      expect(accepted.rewards[0]).toMatchObject({ target: { userId: ACTOR.userId, workspaceId: ACTOR.personalWorkspaceId }, startsAt: now, status: "pending" });
      expectCounts({ claims: 1, rewards: 1, budget: 2 });
    }
  });

  it.each([
    { closure: "code", refusal: "not_active" }, { closure: "batch", refusal: "not_active" },
    { closure: "paused", refusal: "not_active" }, { closure: "ended", refusal: "ended" },
    { closure: "expired", refusal: "ended" }, { closure: "switch", refusal: "disabled" },
  ] as const)("PB-RECOVERY-01: original receipt survives $closure while a new request is refused", async ({ closure, refusal }) => {
    const receipt = await issued();
    const code = receipt.codes[0];
    const input = { actor: ACTOR, code: code.code, requestKey: "original", now: NOW };
    const accepted = resultValue(await codes.redeem(input));
    let replayAt = 6000;
    if (closure === "code") {
      resultValue(await codes.disableCode({ codeId: code.codeId, now: 6000 }));
    } else if (closure === "batch") {
      resultValue(await codes.disableBatch({ batchId: receipt.batch.batchId, now: 6000 }));
    } else if (closure === "paused" || closure === "ended") {
      resultValue(await campaigns.setState({ campaignId: code.campaignId, state: closure, now: 6000 }));
    } else if (closure === "expired") {
      replayAt = code.endsAt;
    } else {
      enabled = false;
    }
    expect(resultValue(await codes.redeem({ ...input, now: replayAt }))).toEqual({ ...accepted, replayed: true });
    expect(await codes.redeem({ ...input, requestKey: "new-attempt", now: replayAt }))
      .toEqual({ ok: false, error: { code: refusal } });
    expectCounts({ claims: 1, rewards: 1, budget: 2 });
  });

  it("normalizes whitespace, keeps case sensitivity and refuses reusing a request for another code", async () => {
    const receipt = await issued();
    storage.sqlite.prepare('UPDATE promotion_code SET code=? WHERE "codeId"=?').run("Case-Sensitive", receipt.codes[0].codeId);
    const input = { actor: ACTOR, code: " Case-Sensitive ", requestKey: "original", now: NOW };
    const accepted = resultValue(await codes.redeem(input));
    expect(resultValue(await codes.redeem({ ...input, code: "Case-Sensitive" }))).toEqual({ ...accepted, replayed: true });
    expect(await codes.redeem({ ...input, code: "case-sensitive", requestKey: "wrong-case" }))
      .toEqual({ ok: false, error: { code: "not_found" } });
    expect(await codes.redeem({ ...input, code: receipt.codes[1].code }))
      .toEqual({ ok: false, error: { code: "request_conflict" } });
    expectCounts({ claims: 1, rewards: 1, budget: 2 });
  });

  it("unused codes adopt a new published reward while original receipts preserve the old revision", async () => {
    const issuedCodes = await issued();
    const input = { actor: ACTOR, code: issuedCodes.codes[0].code, requestKey: "original", now: NOW };
    const first = resultValue(await codes.redeem(input));
    const campaign = (await campaigns.get({ campaignId: issuedCodes.batch.campaignId }))!;
    const terms = { ...campaign.draft, rules: [{ ...campaign.draft.rules[0], reward: {
      ...campaign.draft.rules[0].reward!, quantity: 3, packageRef: { id: "next-package", revision: 2 },
    } }] };
    const updated = resultValue(await campaigns.updateDraft({ campaignId: campaign.campaignId, expectedVersion: campaign.draftVersion, terms, now: 6000 }));
    resultValue(await campaigns.publish({ campaignId: campaign.campaignId, expectedVersion: updated.draftVersion, now: 6000 }));
    const next = resultValue(await codes.redeem({ ...input, code: issuedCodes.codes[1].code, requestKey: "next", now: 6000 }));
    expect(next.claim.campaignRevision).toBe(2);
    expect(next.rewards[0]).toMatchObject({ campaignRevision: 2, quantity: 3, packageRef: { id: "next-package", revision: 2 } });
    expect(resultValue(await codes.redeem({ ...input, now: 6000 }))).toEqual({ ...first, replayed: true });
    expect(await codes.getCode({ codeId: issuedCodes.codes[0].codeId })).toEqual(issuedCodes.codes[0]);
    expect(await codes.getCode({ codeId: issuedCodes.codes[1].codeId })).toEqual(issuedCodes.codes[1]);
    expectCounts({ claims: 2, rewards: 2, budget: 4 });
  });
});

describe("PB-REDEEM-01: independent redemption allowances", () => {
  it.each(["user", "code", "batch"] as const)("same-key recovery and N-1/N/N+1 contention preserve the %s allowance", async (scope) => {
    const limit = 3;
    const receipt = await issued({ maximumUserClaims: scope === "batch" ? 10 : limit,
      maximumClaims: scope === "code" ? limit : 10, batchMaximumClaims: scope === "batch" ? limit : 20 });
    const original = { actor: ACTOR, code: receipt.codes[0].code, requestKey: "original", now: NOW };
    const repeated = await Promise.all(Array.from({ length: 6 }, () => codes.redeem(original)));
    const first = resultValue(repeated[0]);
    expect(new Set(repeated.map((result) => resultValue(result).claim.claimId)).size).toBe(1);
    expect(new Set(repeated.map((result) => resultValue(result).rewards[0].rewardId)).size).toBe(1);
    expectCounts({ claims: 1, rewards: 1, budget: 2 });
    function attempt(index: number) {
      return { ...original, requestKey: `attempt-${index}`, actor: scope === "code" ? actor(`member-${index}`) : ACTOR,
        code: receipt.codes[scope === "batch" ? index % receipt.codes.length : 0].code };
    }
    const second = resultValue(await codes.redeem(attempt(1)));
    expectCounts({ claims: limit - 1, rewards: limit - 1, budget: 2 * (limit - 1) });
    const contenders = [attempt(2), attempt(3)];
    const results = await Promise.all(contenders.map((command) => codes.redeem(command)));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: { code: "limit_reached" } }]);
    expectCounts({ claims: limit, rewards: limit, budget: 2 * limit });
    expect(resultValue(await codes.redeem(original))).toEqual({ ...first, replayed: true });
    expect(resultValue(await codes.redeem(attempt(1)))).toEqual({ ...second, replayed: true });
    const winner = results.findIndex((result) => result.ok);
    expect(resultValue(await codes.redeem(contenders[winner]))).toEqual({ ...resultValue(results[winner]), replayed: true });
    expect(await codes.redeem({ ...original, code: receipt.codes[1].code })).toEqual({ ok: false, error: { code: "request_conflict" } });
    expect(await codes.redeem(attempt(4))).toEqual({ ok: false, error: { code: "limit_reached" } });
    expectCounts({ claims: limit, rewards: limit, budget: 2 * limit });
  });

  it.each(["code", "batch"] as const)("a %s disabled after preflight prevents both claim and reward inserts", async (subject) => {
    const receipt = await issued();
    const input = { actor: ACTOR, code: receipt.codes[0].code, requestKey: "intervening-disable", now: NOW };
    expect(resultValue(await codes.preview(input)).eligible).toBe(true);
    storage.beforeBatchOnce(() => {
      if (subject === "code") {
        storage.sqlite.prepare('UPDATE promotion_code SET "disabledAt"=? WHERE "codeId"=?').run(NOW, receipt.codes[0].codeId);
      } else {
        storage.sqlite.prepare('UPDATE promotion_code_batch SET "disabledAt"=? WHERE "batchId"=?').run(NOW, receipt.batch.batchId);
      }
    });
    expect(await codes.redeem(input)).toEqual({ ok: false, error: { code: "not_active" } });
    expectCounts({ claims: 0, rewards: 0, budget: 0 });
  });

  it("per-user code allowance survives new keys and leaves the other code/user allowances intact", async () => {
    const receipt = await issued({ maximumUserClaims: 1, maximumClaims: 3 });
    const input = { actor: ACTOR, code: receipt.codes[0].code, now: NOW };
    resultValue(await codes.redeem({ ...input, requestKey: "first" }));
    expect(await codes.redeem({ ...input, requestKey: "second" })).toEqual({ ok: false, error: { code: "limit_reached" } });
    resultValue(await codes.redeem({ ...input, actor: actor("other"), requestKey: "other" }));
    resultValue(await codes.redeem({ ...input, code: receipt.codes[1].code, requestKey: "other-code" }));
    expectCounts({ claims: 3, rewards: 3, budget: 6 });
  });

  it("the code total caps distinct users without consuming a sibling code", async () => {
    const receipt = await issued({ maximumUserClaims: 1, maximumClaims: 1 });
    const input = { actor: ACTOR, code: receipt.codes[0].code, now: NOW };
    resultValue(await codes.redeem({ ...input, requestKey: "first" }));
    expect(await codes.redeem({ ...input, actor: actor("other"), requestKey: "second" }))
      .toEqual({ ok: false, error: { code: "limit_reached" } });
    resultValue(await codes.redeem({ ...input, code: receipt.codes[1].code, requestKey: "sibling" }));
    expectCounts({ claims: 2, rewards: 2, budget: 4 });
  });

  it("a batch total spans codes and users without consuming an independent batch", async () => {
    const firstBatch = await issued({ batchMaximumClaims: 1 });
    resultValue(await codes.redeem({ actor: ACTOR, code: firstBatch.codes[0].code, requestKey: "first", now: NOW }));
    expect(await codes.redeem({ actor: actor("other"), code: firstBatch.codes[1].code, requestKey: "other", now: NOW }))
      .toEqual({ ok: false, error: { code: "limit_reached" } });
    const nextBatch = resultValue(await issueBatch(batchInput(firstBatch.batch.campaignId)));
    resultValue(await codes.redeem({ actor: ACTOR, code: nextBatch.codes[0].code, requestKey: "next-batch", now: NOW }));
    expectCounts({ claims: 2, rewards: 2, budget: 4 });
  });

  it("campaign user cap spans different codes and batches while another user may still participate", async () => {
    const terms = campaignTerms();
    terms.limits.userClaims = 1;
    const campaignId = await publishedCampaign(terms);
    const firstBatch = resultValue(await issueBatch(batchInput(campaignId)));
    const nextBatch = resultValue(await issueBatch(batchInput(campaignId)));
    const input = { actor: ACTOR, code: firstBatch.codes[0].code, requestKey: "first", now: NOW };
    resultValue(await codes.redeem(input));
    expect(await codes.redeem({ ...input, code: nextBatch.codes[0].code, requestKey: "next-batch" }))
      .toEqual({ ok: false, error: { code: "limit_reached" } });
    resultValue(await codes.redeem({ ...input, actor: actor("other"), code: nextBatch.codes[0].code, requestKey: "other" }));
    expectCounts({ claims: 2, rewards: 2, budget: 4 });
  });

  it.each(["code", "batch"] as const)("two attempts at the last %s slot commit only one complete receipt", async (scope) => {
    const receipt = await issued({ maximumClaims: scope === "code" ? 1 : 5, maximumUserClaims: 1,
      batchMaximumClaims: scope === "batch" ? 1 : 20 });
    const results = await Promise.all([0, 1].map((index) => codes.redeem({
      actor: actor(`user-${index}`), code: receipt.codes[scope === "batch" ? index : 0].code,
      requestKey: `last-${index}`, now: NOW,
    })));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: { code: "limit_reached" } }]);
    expectCounts({ claims: 1, rewards: 1, budget: 2 });
  });
});

async function publishedCampaign(terms: CampaignTerms = campaignTerms()) {
  const campaign = resultValue(await campaigns.createDraft({ terms, now: 1000 }));
  resultValue(await campaigns.publish({ campaignId: campaign.campaignId, expectedVersion: 1, now: 2000 }));
  resultValue(await campaigns.setState({ campaignId: campaign.campaignId, state: "active", now: 3000 }));
  return campaign.campaignId;
}

async function issued(patch: Partial<CreatePromotionCodeBatchInput> = {}): Promise<PromotionCodeBatchReceipt> {
  const campaignId = await publishedCampaign();
  return resultValue(await issueBatch({ ...batchInput(campaignId), ...patch }));
}

function batchInput(campaignId: string): CreatePromotionCodeBatchInput {
  return { requestKey: crypto.randomUUID(), campaignId, ruleKey: "redeem", label: "Channel batch", count: 2, batchMaximumClaims: 20,
    maximumClaims: 5, maximumUserClaims: 5, startsAt: 4000, endsAt: 9000, now: NOW };
}

function actor(userId: string): PromotionActor {
  return { ...ACTOR, userId, personalWorkspaceId: `personal-${userId}` };
}

function expectCounts(expected: { claims: number; rewards: number; budget: number }) {
  const claims = storage.sqlite.prepare('SELECT count(*) AS count,COALESCE(sum("budgetUnits"),0) AS budget FROM promotion_claim').get();
  const rewards = storage.sqlite.prepare("SELECT count(*) AS count FROM promotion_reward").get();
  expect({ claims: claims?.count, rewards: rewards?.count, budget: claims?.budget }).toEqual(expected);
}

function issueBatch(command: CreatePromotionCodeBatchInput) {
  return codes.createBatch({ actorUserId: "staff", command });
}
