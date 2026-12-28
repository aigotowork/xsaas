/** @aiPurpose Verify receipt replay and graph isolation with only native injected capabilities. */
import { expect, test, vi } from "vitest";
import type { PromotionClaimInput, PromotionClaimReceipt } from "../contracts";
import type { PromotionClaimsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { commandParameters } from "./parameters";
import { createPromotionClaimsService } from "./service";

vi.mock("server-only", () => ({}));

const ORIGINAL_TIME = 1_800_000_000_123;

test("replay preserves the original identity and time before configuration, clock or admission I/O", async () => {
  const f = fixture("original");
  const result = await f.service.claim(f.command);
  expect(result).toEqual({ ok: true, value: { ...f.receipt, replayed: true } });
  expect(f.events).toEqual(["find:original", "receipt:original"]);
});

test("a changed request conflicts before rewards or admission I/O", async () => {
  const f = fixture("immutable");
  expect(await f.service.claim({ ...f.command, target: { ...f.command.target, workspaceId: "changed" } }))
    .toEqual({ ok: false, error: { code: "request_conflict" } });
  expect(f.events).toEqual(["find:immutable"]);
});

test("two graphs keep separate receipt storage and live reward projections", async () => {
  const left = fixture("left");
  const right = fixture("right");
  expect(await left.service.claim(left.command)).toEqual({ ok: true, value: { ...left.receipt, replayed: true } });
  right.receipt.rewards[0].status = "succeeded";
  expect(await right.service.claim(right.command)).toMatchObject({ ok: true, value: { claim: { claimId: "right" }, rewards: [{ status: "succeeded" }] } });
  expect(left.receipt.rewards[0].status).toBe("pending");
  expect(left.events).toEqual(["find:left", "receipt:left"]);
  expect(right.events).toEqual(["find:right", "receipt:right"]);
});

function fixture(claimId: string) {
  const events: string[] = [];
  const command: PromotionClaimInput = {
    actor: { userId: "user", verified: true, suspended: false, personalWorkspaceId: "personal" },
    target: { userId: "user", workspaceId: "personal" }, campaignId: "campaign", ruleKey: "daily",
    source: { kind: "check_in", sourceId: "original-source" }, periodKey: "original-period", requestKey: "original-request",
  };
  const receipt: PromotionClaimReceipt = {
    claim: { claimId, campaignId: command.campaignId, campaignRevision: 1, ruleKey: command.ruleKey,
      actorUserId: command.actor.userId, target: command.target, source: command.source,
      periodKey: command.periodKey, requestKey: command.requestKey, createdAt: ORIGINAL_TIME },
    rewards: [{ rewardId: `reward:${claimId}`, claimId, campaignId: command.campaignId, campaignRevision: 1,
      ruleKey: command.ruleKey, source: command.source, target: command.target,
      packageRef: { id: "package", revision: 1 }, quantity: 1, budgetUnits: 1,
      startsAt: ORIGINAL_TIME, expiresAt: null, status: "pending", createdAt: ORIGINAL_TIME }],
    replayed: false,
  };
  const store: PromotionClaimsRepo = {
    async findRequest() {
      events.push(`find:${claimId}`);
      return { parameters: commandParameters(command), claim: receipt.claim };
    },
    async readReceipt({ replayed }) {
      events.push(`receipt:${claimId}`);
      return { ...receipt, replayed };
    },
    readLatest: unexpected, readContext: unexpected, readFactHold: unexpected, readUsage: unexpected,
    codeFailure: unexpected, commit: unexpected, hasAdmission: unexpected,
    getMine: unexpected, getLatestForRule: unexpected, listMine: unexpected,
  };
  const service = createPromotionClaimsService({ repo: store, admissionsEnabled: unexpected, now: unexpected, newId: unexpected });
  return { service, command, receipt, events };
}

function unexpected(): never {
  throw new Error("replay_touched_new_admission_dependency");
}
