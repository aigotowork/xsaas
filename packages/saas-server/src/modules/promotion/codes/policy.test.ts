/** @aiPurpose Pin issuance boundaries and trusted, replayable code-redemption identities without storage mocks. */
import { describe, expect, it } from "vitest";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { createPromotionCodeBatchSchema, createPromotionCodeBatchRequestSchema, listPromotionCodeBatchesSchema, listPromotionCodesSchema, previewPromotionCodeSchema, redeemPromotionCodeSchema } from "@xsaas/saas-server/modules/promotion/schemas/code.ts";
import { promotionCodeBatchFailure, promotionCodeBatchReplayFailure, promotionCodeClaimInput } from "./policy";
import type { CampaignRevision, PromotionActor } from "../contracts";
import type { CreatePromotionCodeBatchInput, PromotionCodeBatchReceipt } from "./contracts";

describe("promotion code issuance", () => {
  it("bounds generation and rejects impossible per-user allowances", () => {
    expect(createPromotionCodeBatchSchema.safeParse({ ...batchInput, count: 100 }).success).toBe(true);
    for (const invalid of [{ count: 101 }, { count: 0 }, { count: 1.5 }, { maximumClaims: 0 },
      { batchMaximumClaims: Number.MAX_SAFE_INTEGER + 1 }, { maximumUserClaims: 3 }]) {
      expect(createPromotionCodeBatchSchema.safeParse({ ...batchInput, ...invalid }).success).toBe(false);
    }
  });

  it("requires bounded original command keys and validates trusted actor separately", () => {
    for (const requestKey of ["k", "k".repeat(128)]) {
      expect(createPromotionCodeBatchSchema.safeParse({ ...batchInput, requestKey }).success).toBe(true);
    }
    for (const requestKey of [undefined, "", "k".repeat(129)]) {
      expect(createPromotionCodeBatchSchema.safeParse({ ...batchInput, requestKey }).success).toBe(false);
    }
    const command = { ...batchInput };
    expect(createPromotionCodeBatchRequestSchema.safeParse({ actorUserId: "staff", command }).success).toBe(true);
    for (const envelope of [{ command }, { actorUserId: "", command }, { actorUserId: "staff", command: { ...command, actorUserId: "forged" } }, { actorUserId: "staff", command, extra: "not-allowed" }]) {
      expect(createPromotionCodeBatchRequestSchema.safeParse(envelope).success).toBe(false);
    }
    expect(createPromotionCodeBatchSchema.safeParse({ ...command, actorUserId: "forged" }).success).toBe(false);
    expect(createPromotionCodeBatchSchema.safeExtend({ now: z.never().optional() }).safeParse({ ...command, now: 1 }).success).toBe(false);
  });

  it("keeps issuance lookup off ordinary code listings and disallows command continuations", () => {
    const issuance = { actorUserId: "staff", requestKey: "original" };
    expect(listPromotionCodeBatchesSchema.safeParse({ issuance, page: { limit: 1 } }).success).toBe(true);
    expect(listPromotionCodeBatchesSchema.safeParse({ issuance, page: { cursor: "next" } }).success).toBe(false);
    expect(listPromotionCodeBatchesSchema.safeParse({ issuance: { requestKey: "original" } }).success).toBe(false);
    expect(listPromotionCodesSchema.safeParse({ issuance }).success).toBe(false);
  });

  it("uses a released redemption rule with a reward", () => {
    expect(promotionCodeBatchFailure({ input: batchInput, revision })).toBeUndefined();
    expect(promotionCodeBatchFailure({ input: batchInput, revision: null })).toEqual({ code: "not_found" });
    expect(promotionCodeBatchFailure({ input: { ...batchInput, campaignId: "other" }, revision })).toEqual({ code: "not_eligible" });
    expect(promotionCodeBatchFailure({ input: { ...batchInput, ruleKey: "missing" }, revision })).toEqual({ code: "not_eligible" });
    for (const kind of ["onboarding", "referral_registration", "checkout_discount"] as const) {
      expect(promotionCodeBatchFailure({ input: batchInput, revision: { ...revision, rules: [{ ...revision.rules[0], kind }] } })).toEqual({ code: "not_eligible" });
    }
    expect(promotionCodeBatchFailure({ input: batchInput, revision: { ...revision, rules: [{ ...revision.rules[0], reward: undefined }] } })).toEqual({ code: "not_eligible" });
  });

  it("keeps code windows inside the released campaign window", () => {
    expect(promotionCodeBatchFailure({ input: { ...batchInput, startsAt: revision.startsAt, endsAt: revision.endsAt }, revision })).toBeUndefined();
    expect(promotionCodeBatchFailure({ input: { ...batchInput, startsAt: revision.startsAt - 1 }, revision })).toEqual({ code: "invalid_input" });
    expect(promotionCodeBatchFailure({ input: { ...batchInput, endsAt: revision.endsAt + 1 }, revision })).toEqual({ code: "invalid_input" });
    expect(createPromotionCodeBatchSchema.safeParse({ ...batchInput, endsAt: batchInput.startsAt }).success).toBe(false);
    expect(createPromotionCodeBatchSchema.safeParse({ ...batchInput, endsAt: batchInput.startsAt - 1 }).success).toBe(false);
  });
});

describe("original issuance receipt selection", () => {
  it("ignores retry time and current disable markers while preserving original terms", () => {
    expect(promotionCodeBatchReplayFailure({ command: { ...batchInput, now: 9999 }, receipt: storedReceipt })).toBeUndefined();
    const disabled = { batch: { ...storedReceipt.batch, disabledAt: 900 }, codes: storedReceipt.codes.map((code) => ({ ...code, disabledAt: 950 })) };
    expect(promotionCodeBatchReplayFailure({ command: batchInput, receipt: disabled })).toBeUndefined();
  });

  it("refuses a different original allowance without returning a replacement decision", () => {
    expect(promotionCodeBatchReplayFailure({ command: { ...batchInput, maximumClaims: 3 }, receipt: storedReceipt }))
      .toEqual({ code: "request_conflict" });
  });

  it("fails closed on incomplete or unrelated stored children", () => {
    expect(promotionCodeBatchReplayFailure({ command: batchInput, receipt: { ...storedReceipt, codes: storedReceipt.codes.slice(1) } }))
      .toEqual({ code: "not_ready" });
    const unrelated = storedReceipt.codes.map((code, index) => index === 0 ? { ...code, campaignId: "other" } : code);
    expect(promotionCodeBatchReplayFailure({ command: batchInput, receipt: { ...storedReceipt, codes: unrelated } }))
      .toEqual({ code: "not_ready" });
  });
});

describe("promotion code entry", () => {
  it("trims surrounding whitespace while preserving case and raw input bounds", () => {
    expect(previewPromotionCodeSchema.parse({ code: "  Ab_cD-12  " })).toEqual({ code: "Ab_cD-12" });
    expect(previewPromotionCodeSchema.safeParse({ code: " " }).success).toBe(false);
    expect(previewPromotionCodeSchema.safeParse({ code: `${" ".repeat(128)}x` }).success).toBe(false);
  });

  it("bounds original retry keys and excludes browser actor, target and clock facts", () => {
    const schema = redeemPromotionCodeSchema.omit({ now: true });
    expect(schema.safeParse({ code: "Ab_cD-12", requestKey: "a".repeat(128) }).success).toBe(true);
    expect(schema.safeParse({ code: "Ab_cD-12", requestKey: "a".repeat(129) }).success).toBe(false);
    for (const fact of [{ actor }, { target: { workspaceId: "other" } }, { now: 0 }, { registeredAt: 0 }, { productRef: { id: "forged", revision: 1 } }]) {
      expect(schema.safeParse({ code: "Ab_cD-12", requestKey: "retry", ...fact }).success).toBe(false);
    }
  });

  it("remains representable in machine contracts", () => {
    const schema = z.toJSONSchema(redeemPromotionCodeSchema.omit({ now: true }), { io: "input" });
    expect(schema).toMatchObject({ type: "object", required: ["code", "requestKey"], additionalProperties: false });
  });
});

describe("trusted redemption commands", () => {
  it("fixes campaign, rule and beneficiary from stored code and trusted actor", () => {
    const input = { actor: { ...actor, registeredAt: 1000 }, code: "customer-entry", target: { userId: "other", workspaceId: "other" }, campaignId: "other",
      registeredAt: 0, productRef: { id: "forged", revision: 1 } };
    const command = promotionCodeClaimInput({ input, code: storedCode, requestKey: "original" });
    expect(command).toMatchObject({
      campaignId: storedCode.campaignId, ruleKey: storedCode.ruleKey, codeId: storedCode.codeId,
      target: { userId: actor.userId, workspaceId: actor.personalWorkspaceId },
      source: { kind: "redemption" }, periodKey: "redemption", requestKey: "original",
    });
    expect(command.now).toBeUndefined();
    expect(command.actor.registeredAt).toBe(1000);
    expect(command.registeredAt).toBeUndefined();
    expect(command.productRef).toBeUndefined();
  });

  it("preserves retry identity while allowing another quota-controlled redemption", () => {
    const original = promotionCodeClaimInput({ input: { actor, code: "x", now: 500 }, code: storedCode, requestKey: "original" });
    const retried = promotionCodeClaimInput({ input: { actor, code: " x ", now: 900 }, code: storedCode, requestKey: "original" });
    const next = promotionCodeClaimInput({ input: { actor, code: "x" }, code: storedCode, requestKey: "next" });
    expect(retried.source).toEqual(original.source);
    expect(retried.requestKey).toBe(original.requestKey);
    expect(next.source.sourceId).not.toBe(original.source.sourceId);
    expect(promotionCodeClaimInput({ input: { actor, code: "x" }, code: { ...storedCode, codeId: "another-code" }, requestKey: "original" }).source.sourceId).not.toBe(original.source.sourceId);
  });

  it("keeps the source identity bounded even when retry keys contain escaped characters", () => {
    const command = promotionCodeClaimInput({ input: { actor, code: "x" }, code: storedCode, requestKey: "\u0000".repeat(128) });
    expect(command.source.sourceId.length).toBeLessThanOrEqual(255);
  });
});

const actor: PromotionActor = { userId: "member", verified: true, suspended: false, personalWorkspaceId: "personal" };
const storedCode = { codeId: "a".repeat(24), campaignId: "launch", ruleKey: "redeem" };
const batchInput: CreatePromotionCodeBatchInput = {
  requestKey: "original-issuance", campaignId: "launch", ruleKey: "redeem", label: "Launch invitations", count: 10, batchMaximumClaims: 10,
  maximumClaims: 2, maximumUserClaims: 1, startsAt: 200, endsAt: 800,
};
const revision: CampaignRevision = {
  campaignId: "launch", revision: 1, publishedAt: 50, name: "Launch", startsAt: 100, endsAt: 1000,
  limits: { campaignClaims: 1000, userClaims: 10, userPeriodClaims: 10, budgetUnits: 1000 },
  rules: [{ key: "redeem", kind: "redeem_package", combinesWithReferral: false,
    conditions: { verifiedOnly: true, personalOnly: true },
    reward: { packageRef: { id: "example-package", revision: 1 }, quantity: 1, budgetUnits: 1, delaySeconds: 0 },
  }],
};

const storedReceipt: PromotionCodeBatchReceipt = {
  batch: { batchId: "original-batch", campaignId: batchInput.campaignId, ruleKey: batchInput.ruleKey, label: batchInput.label,
    count: batchInput.count, maximumClaims: batchInput.batchMaximumClaims, createdAt: 100, disabledAt: null },
  codes: Array.from({ length: batchInput.count }, (_, index) => ({
    codeId: `code-${index}`, code: `value-${index}`, batchId: "original-batch", campaignId: batchInput.campaignId,
    ruleKey: batchInput.ruleKey, maximumClaims: batchInput.maximumClaims, maximumUserClaims: batchInput.maximumUserClaims,
    startsAt: batchInput.startsAt, endsAt: batchInput.endsAt, createdAt: 100, disabledAt: null,
  })),
};
