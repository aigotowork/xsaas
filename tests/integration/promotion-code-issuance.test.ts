import { createD1DiscountResourcesRepo, createD1PromotionCampaignRepo, createD1PromotionCodesRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
/** @aiPurpose Accept original code-issuance commands, maximum batches and rollback against real D1. */
import { validateCampaignCheckout } from "@xsaas/saas-server/modules/promotion/campaigns/checkout.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createApplicationPromotionClaims } from "@xsaas/saas-server/composition/promotion/index.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { env } from "cloudflare:workers";
import { describe, expect, test } from "vitest";
import { createPromotionCampaignsService } from "@xsaas/saas-server/modules/promotion/campaigns/index.ts";
import { createPromotionCodesService } from "@xsaas/saas-server/modules/promotion/codes/service.ts";
import type { CampaignTerms, PromotionResult } from "@xsaas/saas-server/modules/promotion/contracts.ts";

const NOW = Date.UTC(2026, 10, 2);

describe("D4 original issuance on real D1", () => {
  test("maximum-size concurrent equal commands commit one complete original batch", async () => {
    const fixture = await context();
    const results = await Promise.all(Array.from({ length: 4 }, () => fixture.codes.createBatch(fixture.input)));
    const original = value(results[0]);
    expect(results.map(value)).toEqual(Array.from({ length: 4 }, () => original));
    expect(original.codes).toHaveLength(100);
    expect(new Set(original.codes.map((code) => code.code)).size).toBe(100);
    expect(original.codes.map((code) => code.codeId)).toEqual(original.codes.map((code) => code.codeId).sort().reverse());
    expect(original.batch).not.toHaveProperty("issuanceActorUserId");
    expect(original.batch).not.toHaveProperty("issuanceRequestKey");
    await expectPopulation({ campaignId: fixture.input.command.campaignId, batches: 1, codes: 100 });
  });

  test("different first parameters select one winner and never append a losing child set", async () => {
    const fixture = await context();
    const results = await Promise.all([fixture.input, { ...fixture.input, command: { ...fixture.input.command, count: 1 } }]
      .map((input) => fixture.codes.createBatch(input)));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: { code: "request_conflict" } }]);
    const winner = results.find((result) => result.ok);
    if (!winner?.ok) {
      throw new Error("missing_issuance_winner");
    }
    await expectPopulation({ campaignId: fixture.input.command.campaignId, batches: 1, codes: winner.value.batch.count });
  });

  test("committed response loss recovers original identity and current disable after revision/end", async () => {
    const fixture = await context();
    let lose = true;
    const database: D1Database = {
      prepare: env.D1_DB.prepare.bind(env.D1_DB), batch: env.D1_DB.batch.bind(env.D1_DB),
      exec: env.D1_DB.exec.bind(env.D1_DB), dump: env.D1_DB.dump.bind(env.D1_DB),
      withSession() {
        const session = env.D1_DB.withSession("first-primary");
        return {
          prepare: session.prepare.bind(session), getBookmark: session.getBookmark.bind(session),
          async batch<T>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
            const result = await session.batch<T>(statements);
            if (lose) {
              lose = false;
              throw new Error("issuance_response_lost_after_commit");
            }
            return result;
          },
        };
      },
    };
    const original = value(await createPromotionCodesService({ repo: createD1PromotionCodesRepo({ database: database.withSession("first-primary"), now: Date.now }), claims: createApplicationPromotionClaims({ database: database }), now: Date.now, newId: createRandomId }).createBatch(fixture.input));
    expect(lose).toBe(false);
    value(await fixture.codes.disableBatch({ batchId: original.batch.batchId, now: NOW + 1 }));
    value(await fixture.codes.disableCode({ codeId: original.codes[0].codeId, now: NOW + 2 }));
    const terms = { ...fixture.terms, rules: fixture.terms.rules.map((rule) => ({ ...rule, key: "replacement" })) };
    value(await fixture.campaigns.updateDraft({ campaignId: fixture.input.command.campaignId, expectedVersion: 2, terms, now: NOW + 3 }));
    value(await fixture.campaigns.publish({ campaignId: fixture.input.command.campaignId, expectedVersion: 3, now: NOW + 3 }));
    value(await fixture.campaigns.setState({ campaignId: fixture.input.command.campaignId, state: "ended", now: NOW + 4 }));
    const replay = value(await fixture.codes.createBatch({ ...fixture.input, command: { ...fixture.input.command, now: NOW + 999_999 } }));
    expect(replay.batch).toEqual({ ...original.batch, disabledAt: NOW + 1 });
    expect(replay.codes).toEqual(original.codes.map((code, index) => index === 0 ? { ...code, disabledAt: NOW + 2 } : code));
    const lookup = await fixture.codes.listBatches({ issuance: { actorUserId: fixture.input.actorUserId, requestKey: fixture.input.command.requestKey } });
    expect(lookup).toEqual({ items: [replay.batch], nextCursor: null });
    expect(await fixture.codes.createBatch({ ...fixture.input, command: { ...fixture.input.command, label: "changed" } }))
      .toEqual({ ok: false, error: { code: "request_conflict" } });
    await expectPopulation({ campaignId: fixture.input.command.campaignId, batches: 1, codes: 100 });
  });

  test("late maximum-size child failure rolls back every row and the original key can retry", async () => {
    const fixture = await context();
    const campaignId = fixture.input.command.campaignId;
    const trigger = `d4_late_${crypto.randomUUID().replaceAll("-", "")}`;
    await env.D1_DB.prepare(`CREATE TRIGGER "${trigger}" BEFORE INSERT ON promotion_code
      WHEN NEW."campaignId" = '${campaignId}' AND (SELECT COUNT(*) FROM promotion_code WHERE "campaignId" = NEW."campaignId") = 99
      BEGIN SELECT RAISE(ABORT, 'd4_late_code_failure'); END`).run();
    try {
      await expect(fixture.codes.createBatch(fixture.input)).rejects.toThrow();
      await expectPopulation({ campaignId, batches: 0, codes: 0 });
    } finally {
      await env.D1_DB.prepare(`DROP TRIGGER "${trigger}"`).run();
    }
    expect(value(await fixture.codes.createBatch(fixture.input)).codes).toHaveLength(100);
    await expectPopulation({ campaignId, batches: 1, codes: 100 });
  });

  test("legacy null identities retain original IDs and do not become guessed command receipts", async () => {
    const fixture = await context();
    fixture.input.command.count = 1;
    const legacy = value(await fixture.codes.createBatch(fixture.input));
    await env.D1_DB.prepare('UPDATE promotion_code_batch SET "issuanceActorUserId"=NULL,"issuanceRequestKey"=NULL WHERE "batchId"=?')
      .bind(legacy.batch.batchId).run();
    expect(await fixture.codes.getBatch({ batchId: legacy.batch.batchId })).toEqual(legacy.batch);
    expect((await fixture.codes.listBatches({ issuance: { actorUserId: fixture.input.actorUserId, requestKey: fixture.input.command.requestKey } })).items).toEqual([]);
    const fresh = value(await fixture.codes.createBatch(fixture.input));
    expect(fresh.batch.batchId).not.toBe(legacy.batch.batchId);
    expect((await fixture.codes.listCodes({ batchId: legacy.batch.batchId })).items).toEqual(legacy.codes);
    await expectPopulation({ campaignId: fixture.input.command.campaignId, batches: 2, codes: 2 });
  });
});

describe("D4 same-key correction on real D1", () => {
  test.each(["not_found", "not_eligible", "invalid_input"] as const)("direct %s refusal leaves the same key available for explicit correction", async (failure) => {
    const fixture = await context();
    const corrected = fixture.input;
    const original = { ...corrected, command: { ...corrected.command,
      ...(failure === "not_found" ? { campaignId: "missing-campaign" }
        : failure === "not_eligible" ? { ruleKey: "missing-rule" } : { startsAt: fixture.terms.startsAt - 1 }),
    } };
    expect(original.command.requestKey).toBe(corrected.command.requestKey);
    expect(await fixture.codes.createBatch(original)).toEqual({ ok: false, error: { code: failure } });
    const issuance = { actorUserId: corrected.actorUserId, requestKey: corrected.command.requestKey };
    expect(await fixture.codes.listBatches({ issuance })).toEqual({ items: [], nextCursor: null });
    await expectPopulation({ campaignId: corrected.command.campaignId, batches: 0, codes: 0 });
    const receipt = value(await fixture.codes.createBatch(corrected));
    expect(receipt.batch).toMatchObject({ campaignId: corrected.command.campaignId, ruleKey: corrected.command.ruleKey, count: corrected.command.count });
    expect(value(await fixture.codes.createBatch(corrected))).toEqual(receipt);
    expect(await fixture.codes.createBatch(original)).toEqual({ ok: false, error: { code: "request_conflict" } });
    expect(await fixture.codes.listBatches({ issuance })).toEqual({ items: [receipt.batch], nextCursor: null });
    await expectPopulation({ campaignId: corrected.command.campaignId, batches: 1, codes: corrected.command.count });
  });

  test.each(["original", "correction"] as const)("the %s can commit first despite a later refusal and absent lookup", async (firstCommit) => {
    const fixture = await context();
    const original = fixture.input;
    const correction = { ...original, command: { ...original.command, ruleKey: "replacement", label: "Corrected issuance", count: 1 } };
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let hold = true;
    // Hold delivery of one native prepared batch; every released statement still executes on real D1.
    const database: D1Database = {
      prepare: env.D1_DB.prepare.bind(env.D1_DB), batch: env.D1_DB.batch.bind(env.D1_DB),
      exec: env.D1_DB.exec.bind(env.D1_DB), dump: env.D1_DB.dump.bind(env.D1_DB),
      withSession() {
        const session = env.D1_DB.withSession("first-primary");
        return {
          prepare: session.prepare.bind(session), getBookmark: session.getBookmark.bind(session),
          async batch<T>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
            if (hold) {
              hold = false;
              entered.resolve();
              await release.promise;
            }
            return session.batch<T>(statements);
          },
        };
      },
    };
    const inFlight = createPromotionCodesService({ repo: createD1PromotionCodesRepo({ database: database.withSession("first-primary"), now: Date.now }), claims: createApplicationPromotionClaims({ database: database }), now: Date.now, newId: createRandomId }).createBatch(original);
    await entered.promise;
    try {
      const campaignId = original.command.campaignId;
      const terms = { ...fixture.terms, rules: fixture.terms.rules.map((rule) => ({ ...rule, key: correction.command.ruleKey })) };
      value(await fixture.campaigns.updateDraft({ campaignId, expectedVersion: 2, terms, now: NOW + 1 }));
      value(await fixture.campaigns.publish({ campaignId, expectedVersion: 3, now: NOW + 1 }));
      expect(await fixture.codes.createBatch(original)).toEqual({ ok: false, error: { code: "not_eligible" } });
      const issuance = { actorUserId: original.actorUserId, requestKey: original.command.requestKey };
      expect(await fixture.codes.listBatches({ issuance })).toEqual({ items: [], nextCursor: null });
      await expectPopulation({ campaignId, batches: 0, codes: 0 });
      const winningInput = firstCommit === "original" ? original : correction;
      if (firstCommit === "original") {
        release.resolve();
      }
      const winner = value(await (firstCommit === "original" ? inFlight : fixture.codes.createBatch(correction)));
      release.resolve();
      const loser = await (firstCommit === "original" ? fixture.codes.createBatch(correction) : inFlight);
      expect(loser).toEqual({ ok: false, error: { code: "request_conflict" } });
      expect(winner.batch).toMatchObject({ ruleKey: winningInput.command.ruleKey, label: winningInput.command.label, count: winningInput.command.count });
      expect(value(await fixture.codes.createBatch(winningInput))).toEqual(winner);
      expect(await fixture.codes.listBatches({ issuance })).toEqual({ items: [winner.batch], nextCursor: null });
      expect((await fixture.codes.listCodes({ batchId: winner.batch.batchId, page: { limit: 100 } })).items).toEqual(winner.codes);
      await expectPopulation({ campaignId, batches: 1, codes: winningInput.command.count });
    } finally {
      release.resolve();
      await inFlight;
    }
  });
});

async function context() {
  const campaigns = createPromotionCampaignsService({ repo: createD1PromotionCampaignRepo({ db: getDB(), now: Date.now }), now: Date.now, validatePackage: () => true, validateCheckout: (input) => validateCampaignCheckout({ ...input, readResource: createD1DiscountResourcesRepo({ database: (getDB()).$client }).get }) });
  const terms: CampaignTerms = {
    name: "D4 original issuance", startsAt: NOW - 1000, endsAt: NOW + 100_000,
    limits: { campaignClaims: 100, userClaims: 100, userPeriodClaims: 100, budgetUnits: 1000 },
    rules: [{ key: "redeem", kind: "redeem_package", combinesWithReferral: false,
      conditions: { verifiedOnly: true, personalOnly: true },
      reward: { packageRef: { id: "d4-fixture", revision: 1 }, quantity: 1, budgetUnits: 1, delaySeconds: 0 } }],
  };
  const campaign = value(await campaigns.createDraft({ terms, now: NOW }));
  value(await campaigns.publish({ campaignId: campaign.campaignId, expectedVersion: 1, now: NOW }));
  return { campaigns, terms, codes: createPromotionCodesService({ repo: createD1PromotionCodesRepo({ database: env.D1_DB.withSession("first-primary"), now: Date.now }), claims: createApplicationPromotionClaims({ database: env.D1_DB }), now: Date.now, newId: createRandomId }), input: {
    actorUserId: "d4-staff", command: { requestKey: crypto.randomUUID(), campaignId: campaign.campaignId, ruleKey: "redeem",
      label: "Original issuance", count: 100, batchMaximumClaims: 50, maximumClaims: 5, maximumUserClaims: 2,
      startsAt: NOW, endsAt: NOW + 10_000, now: NOW },
  } };
}

async function expectPopulation({ campaignId, batches, codes }: { campaignId: string; batches: number; codes: number }) {
  const query = env.D1_DB.prepare(`SELECT
    (SELECT COUNT(*) FROM promotion_code_batch WHERE "campaignId"=?) AS batches,
    (SELECT COUNT(*) FROM promotion_code WHERE "campaignId"=?) AS codes,
    (SELECT COUNT(*) FROM promotion_claim WHERE "campaignId"=?) AS claims,
    (SELECT COUNT(*) FROM promotion_reward WHERE "campaignId"=?) AS rewards`).bind(campaignId, campaignId, campaignId, campaignId);
  expect(await query.first()).toEqual({ batches, codes, claims: 0, rewards: 0 });
}

function value<T>(result: PromotionResult<T>): T {
  if (!result.ok) {
    throw new Error(`Unexpected refusal: ${result.error.code}`);
  }
  return result.value;
}
