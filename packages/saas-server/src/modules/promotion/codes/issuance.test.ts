import { createD1DiscountResourcesRepo, createD1PromotionCampaignRepo, createD1PromotionCodesRepo, createD1PromotionClaimsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
/** @aiPurpose Prove original code-issuance identity and one-batch recovery with production SQLite SQL. */
import { validateCampaignCheckout } from "@xsaas/saas-server/modules/promotion/campaigns/checkout.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPromotionCampaignsService } from "../campaigns/index";
import { campaignTerms, createTestDatabase, resultValue } from "@xsaas/app/tests/fixtures/promotion-campaigns.ts";
import { createPromotionCodesService } from "./service";
import { createPromotionClaimsService } from "../claims/service";

vi.mock("server-only", () => ({}));

let storage: ReturnType<typeof createTestDatabase>;
let codes: ReturnType<typeof createPromotionCodesService>;
let campaignId: string;

beforeEach(async () => {
  storage = createTestDatabase();
  codes = createPromotionCodesService({ repo: createD1PromotionCodesRepo({ database: storage.database.withSession("first-primary"), now: Date.now }), claims: createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: storage.database.withSession("first-primary") }), admissionsEnabled: () => true, now: Date.now, newId: createRandomId }), now: Date.now, newId: createRandomId });
  const campaigns = createPromotionCampaignsService({ repo: createD1PromotionCampaignRepo({ db: storage.db, now: Date.now }), now: Date.now, validateCheckout: (input) => validateCampaignCheckout({ ...input, readResource: createD1DiscountResourcesRepo({ database: storage.database.withSession("first-primary") }).get }), validatePackage: () => true });
  const campaign = resultValue(await campaigns.createDraft({ terms: campaignTerms(), now: 1000 }));
  campaignId = campaign.campaignId;
  resultValue(await campaigns.publish({ campaignId, expectedVersion: 1, now: 2000 }));
});
afterEach(() => storage.sqlite.close());

describe("D4 original issuance command", () => {
  it("converges equal concurrent maximum-size requests to exactly one original batch", async () => {
    const input = issuance();
    const results = await Promise.all(Array.from({ length: 4 }, () => codes.createBatch(input)));
    const receipt = resultValue(results[0]);
    expect(results.map(resultValue)).toEqual(Array.from({ length: 4 }, () => receipt));
    expect(receipt.codes).toHaveLength(100);
    expect(receipt.codes.map((code) => code.codeId)).toEqual(receipt.codes.map((code) => code.codeId).sort().reverse());
    expect(storage.sqlite.prepare("SELECT count(*) AS count FROM promotion_code_batch").get()?.count).toBe(1);
    expect(storage.sqlite.prepare("SELECT count(*) AS count FROM promotion_code").get()?.count).toBe(100);
    expect(receipt.batch).not.toHaveProperty("issuanceActorUserId");
    expect(receipt.batch).not.toHaveProperty("issuanceRequestKey");
  });

  it("returns original IDs after a lost caller reply and refuses a changed committed command", async () => {
    const input = issuance();
    const committed = resultValue(await codes.createBatch(input));
    expect(resultValue(await codes.createBatch({ ...input, command: { ...input.command, now: 9000 } }))).toEqual(committed);
    expect(await codes.createBatch({ ...input, command: { ...input.command, count: 1 } }))
      .toEqual({ ok: false, error: { code: "request_conflict" } });
    expect((await codes.listBatches({ issuance: { actorUserId: input.actorUserId, requestKey: input.command.requestKey } })).items)
      .toEqual([committed.batch]);
  });

  it("reconciles a real successful batch whose response is lost", async () => {
    const input = issuance();
    const session = storage.database.withSession("first-primary");
    const originalBatch = session.batch.bind(session);
    vi.spyOn(session, "batch").mockImplementationOnce(async (statements) => {
      await originalBatch(statements);
      throw new Error("lost_after_commit");
    });
    const recovered = resultValue(await codes.createBatch(input));
    expect(resultValue(await codes.createBatch(input))).toEqual(recovered);
    expect(storage.sqlite.prepare("SELECT count(*) AS count FROM promotion_code_batch").get()?.count).toBe(1);
  });

  it.each([
    { campaignId: "different" }, { ruleKey: "different" }, { label: "different" }, { count: 1 },
    { batchMaximumClaims: 51 }, { maximumClaims: 6 }, { maximumUserClaims: 3 }, { startsAt: 4001 }, { endsAt: 8999 },
  ])("rejects changed committed parameters %j before new campaign validation", async (changed) => {
    const input = issuance();
    const original = resultValue(await codes.createBatch(input));
    expect(await codes.createBatch({ ...input, command: { ...input.command, ...changed } }))
      .toEqual({ ok: false, error: { code: "request_conflict" } });
    expect(resultValue(await codes.createBatch(input))).toEqual(original);
  });

  it("normalizes labels while preserving actor and case-sensitive key namespaces", async () => {
    const input = issuance();
    input.command.count = 1;
    const original = resultValue(await codes.createBatch({ ...input, command: { ...input.command, label: "  Original batch  " } }));
    expect(resultValue(await codes.createBatch(input))).toEqual(original);
    const otherActor = resultValue(await codes.createBatch({ ...input, actorUserId: "other-staff" }));
    const otherKey = resultValue(await codes.createBatch({ ...input, command: { ...input.command, requestKey: "Original-issuance" } }));
    expect(new Set([original, otherActor, otherKey].map((receipt) => receipt.batch.batchId)).size).toBe(3);
    expect(await codes.listBatches({ issuance: { actorUserId: "staff", requestKey: input.command.requestKey } }))
      .toEqual({ items: [original.batch], nextCursor: null });
    expect((await codes.listBatches({ campaignId: "different", issuance: { actorUserId: "staff", requestKey: input.command.requestKey } })).items).toEqual([]);
  });

  it("gives one winner and parameter conflict to differing first writers", async () => {
    const input = issuance();
    const results = await Promise.all([input, { ...input, command: { ...input.command, count: 1 } }].map((command) => codes.createBatch(command)));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: { code: "request_conflict" } }]);
    const winner = results.find((result) => result.ok);
    if (!winner?.ok) {
      throw new Error("missing_issuance_winner");
    }
    expect(storage.sqlite.prepare("SELECT count(*) AS count FROM promotion_code").get()?.count).toBe(winner.value.batch.count);
    expect(storage.sqlite.prepare("SELECT count(*) AS count FROM promotion_claim").get()?.count).toBe(0);
    expect(storage.sqlite.prepare("SELECT count(*) AS count FROM promotion_reward").get()?.count).toBe(0);
  });

  it.each(["paused", "ended", "revision"] as const)("recovers disabled original rows after campaign %s", async (state) => {
    const input = issuance();
    input.command.count = 2;
    const original = resultValue(await codes.createBatch(input));
    resultValue(await codes.disableBatch({ batchId: original.batch.batchId, now: 6000 }));
    resultValue(await codes.disableCode({ codeId: original.codes[0].codeId, now: 6500 }));
    const campaigns = createPromotionCampaignsService({ repo: createD1PromotionCampaignRepo({ db: storage.db, now: Date.now }), now: Date.now, validateCheckout: (input) => validateCampaignCheckout({ ...input, readResource: createD1DiscountResourcesRepo({ database: storage.database.withSession("first-primary") }).get }), validatePackage: () => true });
    if (state === "revision") {
      const terms = campaignTerms();
      terms.rules[0].key = "replacement";
      resultValue(await campaigns.updateDraft({ campaignId, expectedVersion: 2, terms, now: 7000 }));
      resultValue(await campaigns.publish({ campaignId, expectedVersion: 3, now: 7000 }));
    } else {
      resultValue(await campaigns.setState({ campaignId, state, now: 7000 }));
    }
    const recovered = resultValue(await codes.createBatch({ ...input, command: { ...input.command, now: 20_000 } }));
    expect(recovered.batch).toEqual({ ...original.batch, disabledAt: 6000 });
    expect(recovered.codes).toEqual(original.codes.map((code, index) => index === 0 ? { ...code, disabledAt: 6500 } : code));
    expect(await codes.getBatch({ batchId: original.batch.batchId })).toEqual(recovered.batch);
    expect(resultValue(await codes.disableBatch({ batchId: original.batch.batchId, now: 8000 }))).toEqual(recovered.batch);
  });

  it.each(["missing", "heterogeneous", "extra", "oversized"] as const)("refuses an incomplete or corrupt original receipt: %s", async (kind) => {
    const input = issuance();
    input.command.count = 2;
    const original = resultValue(await codes.createBatch(input));
    const codeId = original.codes[0].codeId;
    if (kind === "missing") {
      storage.sqlite.prepare('DELETE FROM promotion_code WHERE "codeId"=?').run(codeId);
    } else if (kind === "heterogeneous") {
      storage.sqlite.prepare('UPDATE promotion_code SET "maximumClaims"=6 WHERE "codeId"=?').run(codeId);
    } else if (kind === "extra") {
      storage.sqlite.prepare(`INSERT INTO promotion_code SELECT "codeId" || 'extra',"batchId","campaignId","ruleKey",code || 'extra',"maximumClaims","maximumUserClaims","startsAt","endsAt","disabledAt","createdAt" FROM promotion_code WHERE "codeId"=?`).run(codeId);
    } else {
      storage.sqlite.prepare('UPDATE promotion_code_batch SET count=101 WHERE "batchId"=?').run(original.batch.batchId);
    }
    expect(await codes.createBatch(input)).toEqual({ ok: false, error: { code: "not_ready" } });
    expect(storage.sqlite.prepare("SELECT count(*) AS count FROM promotion_code_batch").get()?.count).toBe(1);
  });

  it("retains legacy null batches without guessing their command owner or key", async () => {
    const input = issuance();
    input.command.count = 1;
    const original = resultValue(await codes.createBatch(input));
    storage.sqlite.prepare('UPDATE promotion_code_batch SET "issuanceActorUserId"=NULL,"issuanceRequestKey"=NULL WHERE "batchId"=?').run(original.batch.batchId);
    expect((await codes.listBatches({ issuance: { actorUserId: input.actorUserId, requestKey: input.command.requestKey } })).items).toEqual([]);
    expect(await codes.getBatch({ batchId: original.batch.batchId })).toEqual(original.batch);
    const fresh = resultValue(await codes.createBatch(input));
    expect(fresh.batch.batchId).not.toBe(original.batch.batchId);
    expect((await codes.listBatches({ campaignId })).items).toHaveLength(2);
    expect((await codes.listCodes({ batchId: original.batch.batchId })).items).toEqual(original.codes);
  });

  it("rejects exact-command continuation and malformed native actor without any write", async () => {
    const input = issuance();
    expect(await codes.createBatch({ ...input, actorUserId: "" })).toEqual({ ok: false, error: { code: "invalid_input" } });
    expect(await codes.createBatch({ ...input, actorUserId: "x".repeat(256) })).toEqual({ ok: false, error: { code: "invalid_input" } });
    await expect(codes.listBatches({ issuance: { actorUserId: "staff", requestKey: input.command.requestKey }, page: { cursor: "anything" } })).rejects.toThrow();
    expect(storage.sqlite.prepare("SELECT count(*) AS count FROM promotion_code_batch").get()?.count).toBe(0);
  });

  it("keeps administrative issuance/recovery separate from disabled customer admission", async () => {
    const input = issuance();
    input.command.count = 1;
    codes = createPromotionCodesService({ repo: createD1PromotionCodesRepo({ database: storage.database.withSession("first-primary"), now: Date.now }), claims: createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: storage.database.withSession("first-primary") }), admissionsEnabled: () => false, now: Date.now, newId: createRandomId }), now: Date.now, newId: createRandomId });
    const campaigns = createPromotionCampaignsService({ repo: createD1PromotionCampaignRepo({ db: storage.db, now: Date.now }), now: Date.now, validateCheckout: (input) => validateCampaignCheckout({ ...input, readResource: createD1DiscountResourcesRepo({ database: storage.database.withSession("first-primary") }).get }), validatePackage: () => true });
    resultValue(await campaigns.setState({ campaignId, state: "active", now: 3000 }));
    const receipt = resultValue(await codes.createBatch(input));
    expect(await codes.redeem({ actor: { userId: "member", verified: true, suspended: false, personalWorkspaceId: "personal-member" }, code: receipt.codes[0].code, requestKey: "redemption-key", now: 5000 }))
      .toEqual({ ok: false, error: { code: "disabled" } });
    expect(resultValue(await codes.createBatch(input))).toEqual(receipt);
  });

  it("rolls back a late child failure and reuses the uncommitted key safely", async () => {
    const input = issuance();
    storage.sqlite.exec("CREATE TRIGGER fail_last_code BEFORE INSERT ON promotion_code WHEN (SELECT count(*) FROM promotion_code) = 99 BEGIN SELECT RAISE(ABORT, 'late_code_failure'); END");
    await expect(codes.createBatch(input)).rejects.toThrow("late_code_failure");
    expect(storage.sqlite.prepare("SELECT count(*) AS count FROM promotion_code_batch").get()?.count).toBe(0);
    expect(storage.sqlite.prepare("SELECT count(*) AS count FROM promotion_code").get()?.count).toBe(0);
    storage.sqlite.exec("DROP TRIGGER fail_last_code");
    expect(resultValue(await codes.createBatch(input)).codes).toHaveLength(100);
  });
});

describe("D4 explicit correction retains the issuance key", () => {
  it.each(["not_found", "not_eligible", "invalid_input"] as const)("allows corrected same-key terms after a direct %s refusal", async (failure) => {
    const corrected = issuance();
    const original = { ...corrected, command: { ...corrected.command,
      ...(failure === "not_found" ? { campaignId: "missing-campaign" }
        : failure === "not_eligible" ? { ruleKey: "missing-rule" } : { startsAt: 999 }),
    } };
    expect(original.command.requestKey).toBe(corrected.command.requestKey);
    expect(await codes.createBatch(original)).toEqual({ ok: false, error: { code: failure } });
    expectIssuancePopulation({ batches: 0, codes: 0 });
    const receipt = resultValue(await codes.createBatch(corrected));
    expect(receipt.batch.campaignId).toBe(corrected.command.campaignId);
    expect(receipt.batch.ruleKey).toBe(corrected.command.ruleKey);
    expect(receipt.codes).toHaveLength(corrected.command.count);
    expect(resultValue(await codes.createBatch(corrected))).toEqual(receipt);
    expect(await codes.createBatch(original)).toEqual({ ok: false, error: { code: "request_conflict" } });
    expectIssuancePopulation({ batches: 1, codes: corrected.command.count });
  });

  it.each(["original", "correction"] as const)("preserves the %s winner when an earlier in-flight proposal survives refusal and empty lookup", async (firstCommit) => {
    const original = issuance();
    const correction = { ...original, command: { ...original.command, ruleKey: "replacement", label: "Corrected batch", count: 1 } };
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const session = storage.database.withSession("first-primary");
    const originalBatch = session.batch.bind(session);
    // Pause the real prepared write, so a later refusal/empty read cannot cancel this older invocation.
    const paused = vi.spyOn(session, "batch").mockImplementationOnce(async (statements) => {
      entered.resolve();
      await release.promise;
      return originalBatch(statements);
    });
    const inFlight = codes.createBatch(original);
    await entered.promise;
    try {
      const campaigns = createPromotionCampaignsService({ repo: createD1PromotionCampaignRepo({ db: storage.db, now: Date.now }), now: Date.now, validateCheckout: (input) => validateCampaignCheckout({ ...input, readResource: createD1DiscountResourcesRepo({ database: storage.database.withSession("first-primary") }).get }), validatePackage: () => true });
      const terms = campaignTerms();
      terms.rules[0].key = correction.command.ruleKey;
      resultValue(await campaigns.updateDraft({ campaignId, expectedVersion: 2, terms, now: 6000 }));
      resultValue(await campaigns.publish({ campaignId, expectedVersion: 3, now: 6000 }));
      expect(await codes.createBatch(original)).toEqual({ ok: false, error: { code: "not_eligible" } });
      const issuanceIdentity = { actorUserId: original.actorUserId, requestKey: original.command.requestKey };
      expect(await codes.listBatches({ issuance: issuanceIdentity })).toEqual({ items: [], nextCursor: null });
      expectIssuancePopulation({ batches: 0, codes: 0 });

      const winningInput = firstCommit === "original" ? original : correction;
      const losingInput = firstCommit === "original" ? correction : original;
      if (firstCommit === "original") {
        release.resolve();
      }
      const winner = resultValue(await (firstCommit === "original" ? inFlight : codes.createBatch(correction)));
      release.resolve();
      const loser = await (firstCommit === "original" ? codes.createBatch(correction) : inFlight);
      expect(loser).toEqual({ ok: false, error: { code: "request_conflict" } });
      expect(winner.batch).toMatchObject({ ruleKey: winningInput.command.ruleKey, label: winningInput.command.label, count: winningInput.command.count });
      expect(winner.batch.ruleKey).not.toBe(losingInput.command.ruleKey);
      expect(resultValue(await codes.createBatch(winningInput))).toEqual(winner);
      expect(await codes.listBatches({ issuance: issuanceIdentity })).toEqual({ items: [winner.batch], nextCursor: null });
      expect((await codes.listCodes({ batchId: winner.batch.batchId, page: { limit: 100 } })).items).toEqual(winner.codes);
      expectIssuancePopulation({ batches: 1, codes: winningInput.command.count });
    } finally {
      release.resolve();
      await inFlight;
      paused.mockRestore();
    }
  });
});

function expectIssuancePopulation(expected: { batches: number; codes: number }) {
  expect(storage.sqlite.prepare(`SELECT
    (SELECT COUNT(*) FROM promotion_code_batch) AS batches,
    (SELECT COUNT(*) FROM promotion_code) AS codes,
    (SELECT COUNT(*) FROM promotion_claim) AS claims,
    (SELECT COUNT(*) FROM promotion_reward) AS rewards`).get()).toEqual({ ...expected, claims: 0, rewards: 0 });
}

function issuance() {
  return { actorUserId: "staff", command: {
    requestKey: "original-issuance", campaignId, ruleKey: "redeem", label: "Original batch", count: 100,
    batchMaximumClaims: 50, maximumClaims: 5, maximumUserClaims: 2, startsAt: 4000, endsAt: 9000, now: 5000,
  } };
}
