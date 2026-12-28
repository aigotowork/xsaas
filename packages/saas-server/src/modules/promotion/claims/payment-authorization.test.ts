/** @aiPurpose Prove persisted referral payment authorization, immutable award identity and stale-worker refusal on SQLite. */
import { createD1PromotionClaimsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { describe, expect, test, vi } from "vitest";
import { createPromotionClaimsService } from "./service";
import { NOW, sqlite, race, runtime, paymentFixture, updatePaymentReceipt, value, counts } from "./service.fixture.ts";
vi.mock("server-only", () => ({}));

describe("Promotion persisted payment authorization on SQLite", () => {
  test("enrolled payment reward survives acquisition end and uses persisted payment deadline", async () => {
    const { input } = paymentFixture({});
    sqlite.exec("UPDATE promotion_campaign SET state='ended'");
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => false, now: () => NOW + 600_000, newId: createRandomId });
    const receipt = value(await claims.claimFromFact(input));
    expect(receipt.rewards[0].startsAt).toBe(input.sourceOccurredAt + 30_000);
    expect(sqlite.prepare('SELECT claimId FROM promotion_enrollment').get()?.claimId).toBeNull();
    expect(await claims.claimFromFact({ ...input, requestKey: "too-late", source: { kind: "payment", sourceId: "late-payment" }, sourceOccurredAt: NOW + 3_600_000 })).toEqual({ ok: false, error: { code: "invalid_input" } });
    expect(await claims.claimFromFact({ ...input, requestKey: "changed-award", source: { kind: "payment", sourceId: "changed-payment" }, reward: { ...input.reward, quantity: 2 } })).toEqual({ ok: false, error: { code: "invalid_input" } });
    expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
  });

  test.each([
    { offset: -1, admitted: false },
    { offset: 0, admitted: true },
    { offset: 3_599_999, admitted: true },
    { offset: 3_600_000, admitted: false },
  ])("frozen payment window checks actual paidAt offset $offset", async ({ offset, admitted }) => {
    const { input, receipt } = paymentFixture({});
    input.sourceOccurredAt = NOW + offset;
    receipt.originalAward!.availableAt = input.sourceOccurredAt + input.reward.delaySeconds * 1000;
    updatePaymentReceipt(receipt);
    sqlite.exec("UPDATE promotion_campaign SET state='ended'");
    const result = await createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => false, now: () => NOW + 500_000_000, newId: createRandomId }).claimFromFact(input);
    if (admitted) {
      expect(value(result).rewards[0].startsAt).toBe(input.sourceOccurredAt + 30_000);
      expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
    } else {
      expect(result).toEqual({ ok: false, error: { code: "invalid_input" } });
      expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
    }
  });

  test.each(["quantity", "maturity", "validity"] as const)("payment receipt replay pins immutable award %s", async (field) => {
    const { input } = paymentFixture({});
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW + 600_000, newId: createRandomId });
    const original = value(await claims.claimFromFact(input));
    const changed = structuredClone(input);
    if (field === "quantity") {
      changed.reward.quantity += 1;
    } else if (field === "maturity") {
      changed.sourceOccurredAt += 1;
    } else {
      changed.reward.validitySeconds = 1;
    }
    expect(await claims.claimFromFact(changed)).toEqual({ ok: false, error: { code: "request_conflict" } });
    expect(value(await claims.claimFromFact(input))).toEqual({ ...original, replayed: true });
    expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
  });

  test("a receipt moved to review after preflight atomically refuses stale payment dispatch", async () => {
    const { input, receipt } = paymentFixture({});
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW + 600_000, newId: createRandomId });
    race.beforeBatch = () => {
      receipt.version = 2;
      receipt.decision = { status: "review", code: "unknown_amount" };
      updatePaymentReceipt(receipt);
    };
    expect(await claims.claimFromFact(input)).toEqual({ ok: false, error: { code: "revision_conflict" } });
    expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
  });

  test("a newer partial-refund authorization cannot be issued by an older worker", async () => {
    const { input, receipt } = paymentFixture({});
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW + 600_000, newId: createRandomId });
    race.beforeBatch = () => {
      receipt.version = 2;
      if (receipt.decision.status === "eligible") {
        receipt.decision.award.revokeQuantity = 1;
        receipt.decision.award.retainedQuantity = 0;
      }
      updatePaymentReceipt(receipt);
    };
    expect(await claims.claimFromFact(input)).toEqual({ ok: false, error: { code: "revision_conflict" } });
    expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
  });

  test.each(["eligible", "waiting", "review", "ineligible"] as const)("only an award-bearing %s receipt can admit a payment source", async (status) => {
    const { input, receipt } = paymentFixture({});
    receipt.decision = status === "review" ? { status, code: "unknown_amount" }
      : status === "ineligible" ? { status, code: "outside_terms" }
        : { status, award: receipt.originalAward! };
    updatePaymentReceipt(receipt);
    const result = await createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW + 600_000, newId: createRandomId }).claimFromFact(input);
    if (status === "eligible" || status === "waiting") {
      const admitted = value(result);
      expect(admitted.rewards[0]).toMatchObject({ status: "pending", startsAt: NOW + 630_000 });
      expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
    } else {
      expect(result).toEqual({ ok: false, error: { code: "revision_conflict" } });
      expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
    }
  });

  test.each(["stale_version", "missing_receipt", "request_identity", "fractional_retained", "negative_revoke", "quantity_sum"] as const)("payment authorization refuses %s with no gross source", async (guard) => {
    const { input, receipt } = paymentFixture({});
    if (guard === "stale_version") {
      input.factAuthorization.receiptVersion = 2;
    } else if (guard === "missing_receipt") {
      input.factAuthorization.receiptIdentity = "missing";
    } else if (guard === "request_identity") {
      input.requestKey = "forged-request";
    } else {
      const award = receipt.originalAward!;
      if (guard === "fractional_retained") {
        award.retainedQuantity = 0.5;
      } else if (guard === "negative_revoke") {
        award.revokeQuantity = -1;
      } else {
        award.retainedQuantity = 2;
      }
      updatePaymentReceipt(receipt);
    }
    expect(await createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW + 600_000, newId: createRandomId }).claimFromFact(input)).toEqual({ ok: false, error: { code: "revision_conflict" } });
    expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
  });

  test.each(["source", "package", "quantity", "maturity", "target"] as const)("payment authorization must match its current %s", async (mismatch) => {
    const { input, receipt } = paymentFixture({});
    const award = receipt.originalAward!;
    if (mismatch === "source") {
      receipt.canonicalPaymentId = "different-payment";
    } else if (mismatch === "package") {
      award.terms.packageRef.id = "different-package";
    } else if (mismatch === "quantity") {
      award.terms.quantity = 2;
    } else if (mismatch === "maturity") {
      award.availableAt += 1000;
    } else {
      receipt.enrollment.target.workspaceId = "different-workspace";
    }
    updatePaymentReceipt(receipt);
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW + 600_000, newId: createRandomId });
    expect(await claims.claimFromFact(input)).toEqual({ ok: false, error: { code: "revision_conflict" } });
    expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
  });

  test("already partially-refunded payment starts held before any scheduler can grant", async () => {
    const { input } = paymentFixture({ partial: true });
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW + 600_000, newId: createRandomId });
    const receipt = value(await claims.claimFromFact(input));
    expect(receipt.rewards[0].status).toBe("blocked");
    expect(sqlite.prepare('SELECT status,lastError,nextAttemptAt FROM promotion_reward').get()).toEqual({ status: "blocked", lastError: "source_hold_pending", nextAttemptAt: NOW + 600_000 });
    expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
  });

  test("an unseen fully-refunded payment cannot create a gross reward source", async () => {
    const { input, receipt } = paymentFixture({});
    if (receipt.decision.status === "eligible") {
      receipt.decision.award.retainedQuantity = 0;
      receipt.decision.award.revokeQuantity = receipt.decision.award.originalQuantity;
    }
    updatePaymentReceipt(receipt);
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW + 600_000, newId: createRandomId });
    expect(await claims.claimFromFact(input)).toEqual({ ok: false, error: { code: "revision_conflict" } });
    expect(counts()).toEqual({ claims: 0, rewards: 0, budget: 0 });
  });

  test("committed payment receipt replays after review with changed transient authorization version", async () => {
    const { input, receipt } = paymentFixture({});
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: (runtime.database as D1Database).withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW + 600_000, newId: createRandomId });
    const first = value(await claims.claimFromFact(input));
    receipt.version = 2;
    receipt.decision = { status: "review", code: "unknown_amount" };
    updatePaymentReceipt(receipt);
    const replay = value(await claims.claimFromFact({ ...input, factAuthorization: { ...input.factAuthorization, receiptVersion: 2 } }));
    expect(replay.replayed).toBe(true);
    expect(replay.rewards[0].rewardId).toBe(first.rewards[0].rewardId);
    expect(counts()).toEqual({ claims: 1, rewards: 1, budget: 10 });
  });

});
