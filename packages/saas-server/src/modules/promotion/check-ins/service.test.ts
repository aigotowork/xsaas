/** @aiPurpose Verify check-in orchestration through the native core contracts without simulating D1 concurrency. */
import { describe, expect, it, vi } from "vitest";

import type { CampaignRevision, PromotionActor, PromotionClaimInput, PromotionClaimReceipt, PromotionClaimsService, PromotionDecision, PromotionResult, PromotionRule } from "../contracts";
import { createPromotionCheckInsService } from "./service";

vi.mock("server-only", () => ({}));

describe("check-in service", () => {
  it.each([
    { mode: "calendar", checkIn: { kind: "calendar_day" as const, timeZone: "UTC" }, nextOffset: 12 * 60 * 60 * 1000 },
    { mode: "rolling", checkIn: { kind: "rolling" as const, intervalSeconds: 60 }, nextOffset: 60_000 },
  ])("PB-CHECKIN-01: $mode replay, revision, boundary and missed periods retain one admission per intent", async ({ checkIn, nextOffset }) => {
    const fixture = makeFixture({ checkIn });
    const first = await fixture.service.claim(fixture.input);
    if (!first.ok) {
      throw new Error("fixture admission failed");
    }
    fixture.setLatest(first.value);
    fixture.revision.revision = 2;
    const repeated = await fixture.service.claim({ ...fixture.input, now: fixture.input.now + 1 });
    expect(repeated).toMatchObject({ ok: true, value: { replayed: true, claim: { campaignRevision: 1 } } });
    expect(await fixture.service.getStatus({ ...fixture.input, now: fixture.input.now + nextOffset - 1 }))
      .toMatchObject({ ok: true, value: { eligible: false, currentClaim: first.value } });
    const boundary = { ...fixture.input, now: fixture.input.now + nextOffset };
    expect(await fixture.service.getStatus(boundary)).toMatchObject({ ok: true, value: { eligible: true, currentClaim: null } });
    const second = await fixture.service.claim(boundary);
    if (!second.ok) {
      throw new Error("fixture admission failed");
    }
    expect(second.value.claim.requestKey).not.toBe(first.value.claim.requestKey);
    fixture.setLatest(second.value);
    const late = await fixture.service.claim({ ...fixture.input, now: fixture.input.now + 4 * 86_400_000 });
    expect(late).toMatchObject({ ok: true, value: { replayed: false } });
    const commands = fixture.claims.claim.mock.calls.map(([command]) => command);
    expect(new Set(commands.map((command) => command.requestKey)).size).toBe(3);
    expect(fixture.claims.claim).toHaveBeenCalledTimes(4);
    expect(commands[3].target).toEqual(first.value.claim.target);
    if (checkIn.kind === "rolling") {
      expect(commands[3].previousClaimId).toBe(second.value.claim.claimId);
    }
  });

  it("uses one shared period for status and admission and fixes the personal target", async () => {
    const fixture = makeFixture();
    const status = await fixture.service.getStatus(fixture.input);
    await fixture.service.claim(fixture.input);
    const previewInput = fixture.claims.preview.mock.calls[0]?.[0];
    const claimInput = fixture.claims.claim.mock.calls[0]?.[0];
    expect(previewInput).toEqual(claimInput);
    expect(claimInput).toMatchObject({
      actor: fixture.input.actor, target: { userId: fixture.input.actor.userId, workspaceId: fixture.input.actor.personalWorkspaceId },
      source: { kind: "check_in" }, periodKey: "day:2026-11-01", now: fixture.input.now,
    });
    expect(status).toMatchObject({ ok: true, value: { eligible: true, currentClaim: null, lastClaimAt: null } });
  });

  it("keeps calendar keys across revisions and replays the persisted request", async () => {
    const fixture = makeFixture();
    const first = await fixture.service.claim(fixture.input);
    if (!first.ok) {
      throw new Error("fixture admission failed");
    }
    fixture.setLatest(first.value);
    fixture.revision.revision = 2;
    const status = await fixture.service.getStatus(fixture.input);
    const second = await fixture.service.claim(fixture.input);
    const [firstCall, secondCall] = fixture.claims.claim.mock.calls.map(([command]) => command);
    expect(secondCall?.periodKey).toBe(firstCall?.periodKey);
    expect(secondCall?.requestKey).toBe(first.value.claim.requestKey);
    expect(secondCall?.source).toEqual(first.value.claim.source);
    expect(second).toMatchObject({ ok: true, value: { replayed: true, claim: { campaignRevision: 1 } } });
    expect(status).toMatchObject({ ok: true, value: { eligible: false, currentClaim: first.value, failure: { code: "already_claimed" }, nextEligibleAt: Date.parse("2026-11-02T00:00:00Z") } });
  });

  it("passes an explicit null predecessor for the first rolling admission", async () => {
    const fixture = makeFixture({ checkIn: { kind: "rolling", intervalSeconds: 60 } });
    await fixture.service.claim(fixture.input);
    expect(fixture.claims.claim).toHaveBeenCalledWith(expect.objectContaining({ previousClaimId: null, periodKey: "rolling:first" }));
  });

  it("replays a rolling receipt while cooling down and uses its claim ID when ready", async () => {
    const fixture = makeFixture({ checkIn: { kind: "rolling", intervalSeconds: 60 } });
    const first = await fixture.service.claim(fixture.input);
    if (!first.ok) {
      throw new Error("fixture admission failed");
    }
    fixture.setLatest(first.value);
    const waiting = await fixture.service.getStatus({ ...fixture.input, now: fixture.input.now + 59_999 });
    const replay = await fixture.service.claim({ ...fixture.input, now: fixture.input.now + 59_999 });
    expect(waiting).toMatchObject({ ok: true, value: { eligible: false, currentClaim: first.value, nextEligibleAt: fixture.input.now + 60_000 } });
    expect(replay).toMatchObject({ ok: true, value: { replayed: true } });
    expect(fixture.claims.claim.mock.calls[1]?.[0].previousClaimId).toBe(fixture.claims.claim.mock.calls[0]?.[0].previousClaimId);
    const next = await fixture.service.claim({ ...fixture.input, now: fixture.input.now + 60_000 });
    expect(fixture.claims.claim).toHaveBeenLastCalledWith(expect.objectContaining({ previousClaimId: first.value.claim.claimId, periodKey: `rolling:${first.value.claim.claimId}` }));
    if (!next.ok) {
      throw new Error("fixture admission failed");
    }
    fixture.setLatest(next.value);
    await fixture.service.claim({ ...fixture.input, now: fixture.input.now + 60_001 });
    expect(fixture.claims.claim.mock.calls[3]?.[0].previousClaimId).toBe(first.value.claim.claimId);
    expect(fixture.claims.claim.mock.calls[3]?.[0].requestKey).toBe(next.value.claim.requestKey);
  });

  it("bounds opaque keys for long identities and keeps distinct scopes separate", async () => {
    const fixture = makeFixture();
    const input = { ...fixture.input, campaignId: "campaign".repeat(30), ruleKey: "rule".repeat(60),
      actor: { ...fixture.input.actor, userId: "user".repeat(60) } };
    fixture.rule.key = input.ruleKey;
    await fixture.service.claim(input);
    await fixture.service.claim({ ...input, campaignId: `${input.campaignId}2` });
    const [first, second] = fixture.claims.claim.mock.calls.map(([command]) => command);
    expect(first?.requestKey.length).toBeLessThanOrEqual(255);
    expect(first?.source.sourceId.length).toBeLessThanOrEqual(255);
    expect(first?.requestKey).not.toBe(second?.requestKey);
  });

  it("preserves the accepted beneficiary when replaying a receipt", async () => {
    const fixture = makeFixture();
    const first = await fixture.service.claim(fixture.input);
    if (!first.ok) {
      throw new Error("fixture admission failed");
    }
    fixture.setLatest(first.value);
    await fixture.service.claim({ ...fixture.input, actor: { ...fixture.input.actor, personalWorkspaceId: "replacement-personal-workspace" } });
    expect(fixture.claims.claim).toHaveBeenLastCalledWith(expect.objectContaining({ target: first.value.claim.target }));
  });

  it("does not use fulfillment success as the rolling clock", async () => {
    const fixture = makeFixture({ checkIn: { kind: "rolling", intervalSeconds: 60 } });
    const first = await fixture.service.claim(fixture.input);
    if (!first.ok) {
      throw new Error("fixture admission failed");
    }
    fixture.setLatest(first.value);
    const status = await fixture.service.getStatus({ ...fixture.input, now: fixture.input.now + 60_000 });
    expect(first.value.rewards).toEqual([]);
    expect(status).toMatchObject({ ok: true, value: { eligible: true, lastClaimAt: fixture.input.now, currentClaim: null } });
  });

  it("shows existing receipts even when core blocks new admissions", async () => {
    const fixture = makeFixture();
    const first = await fixture.service.claim(fixture.input);
    if (!first.ok) {
      throw new Error("fixture admission failed");
    }
    fixture.setLatest(first.value);
    fixture.claims.preview.mockResolvedValue({ ok: false, error: { code: "disabled" } });
    expect(await fixture.service.getStatus(fixture.input)).toMatchObject({ ok: true, value: { eligible: false, currentClaim: first.value, failure: { code: "disabled" } } });
  });

  it("propagates core limits and atomic admission races without a new identity", async () => {
    const fixture = makeFixture({ checkIn: { kind: "rolling", intervalSeconds: 60 } });
    fixture.claims.preview.mockResolvedValue({ ok: true, value: { ...fixture.decision, eligible: false, failure: { code: "budget_exhausted" } } });
    fixture.claims.claim.mockResolvedValue({ ok: false, error: { code: "not_eligible", retryAt: fixture.input.now + 60_000 } });
    expect(await fixture.service.getStatus(fixture.input)).toMatchObject({ ok: true, value: { eligible: false, failure: { code: "budget_exhausted" } } });
    expect(await fixture.service.claim(fixture.input)).toEqual({ ok: false, error: { code: "not_eligible", retryAt: fixture.input.now + 60_000 } });
    expect(fixture.claims.claim).toHaveBeenCalledTimes(1);
  });

  it("takes the admission retry time from a scheduled campaign", async () => {
    const fixture = makeFixture();
    const retryAt = fixture.input.now + 90_000;
    fixture.claims.preview.mockResolvedValue({ ok: false, error: { code: "not_started", retryAt } });
    expect(await fixture.service.getStatus(fixture.input)).toMatchObject({ ok: true, value: { eligible: false, nextEligibleAt: retryAt } });
  });

  it.each(["missing_campaign", "wrong_kind", "missing_period"])("refuses %s without attempting admission", async (reason) => {
    const fixture = makeFixture();
    if (reason === "missing_campaign") {
      fixture.campaigns.getRevision.mockResolvedValue(null);
    } else if (reason === "wrong_kind") {
      fixture.rule.kind = "onboarding";
    } else {
      delete fixture.rule.checkIn;
    }
    expect(await fixture.service.claim(fixture.input)).toEqual({ ok: false, error: { code: "not_found" } });
    expect(fixture.claims.claim).not.toHaveBeenCalled();
  });

  it("refuses invalid temporal input before core mutation", async () => {
    const fixture = makeFixture();
    expect(await fixture.service.claim({ ...fixture.input, now: Number.NaN })).toEqual({ ok: false, error: { code: "invalid_input" } });
    expect(fixture.claims.claim).not.toHaveBeenCalled();
  });

  it("samples the trusted clock once when an explicit instant is absent", async () => {
    const fixture = makeFixture();
    const { now: __now, ...input } = fixture.input;
    await fixture.service.claim(input);
    expect(fixture.clock).toHaveBeenCalledTimes(1);
    expect(fixture.claims.claim).toHaveBeenCalledWith(expect.objectContaining({ now: fixture.input.now }));
    expect(fixture.claims.getLatestForRule).toHaveBeenCalledTimes(1);
    expect(fixture.campaigns.getRevision).toHaveBeenCalledTimes(1);
  });

  it("propagates dependency failures rather than treating them as missing history", async () => {
    const fixture = makeFixture();
    fixture.claims.getLatestForRule.mockRejectedValue(new Error("database unavailable"));
    await expect(fixture.service.claim(fixture.input)).rejects.toThrow("database unavailable");
    expect(fixture.claims.claim).not.toHaveBeenCalled();
  });
});

function makeFixture({ checkIn = { kind: "calendar_day", timeZone: "UTC" } }: {
  checkIn?: NonNullable<PromotionRule["checkIn"]>;
} = {}) {
  const now = Date.parse("2026-11-01T12:00:00Z");
  const actor: PromotionActor = { userId: "check-in-user", verified: true, suspended: false, personalWorkspaceId: "personal-workspace" };
  const input = { actor, campaignId: "campaign", ruleKey: "daily", now };
  const rule: PromotionRule = { key: input.ruleKey, kind: "check_in", conditions: { verifiedOnly: true, personalOnly: true }, checkIn, combinesWithReferral: false };
  const revision: CampaignRevision = {
    campaignId: input.campaignId, revision: 1, publishedAt: now - 1, name: "Check-in test", startsAt: now - 1, endsAt: now + 10 * 86_400_000,
    limits: { campaignClaims: 100, userClaims: 10, userPeriodClaims: 1, budgetUnits: 100 }, rules: [rule],
  };
  const decision: PromotionDecision = { eligible: true, revision, rule, usage: { campaignClaims: 0, userClaims: 0, userPeriodClaims: 0, budgetUnits: 0 } };
  let latest: PromotionClaimReceipt | null = null;
  const campaigns = { getRevision: vi.fn(async (): Promise<CampaignRevision | null> => revision) };
  const claims = {
    getLatestForRule: vi.fn(async () => latest),
    preview: vi.fn(async (__command: PromotionClaimInput): Promise<PromotionResult<PromotionDecision>> => ({ ok: true, value: decision })),
    claim: vi.fn(async (command: PromotionClaimInput): Promise<PromotionResult<PromotionClaimReceipt>> => {
      if (latest?.claim.requestKey === command.requestKey) {
        return { ok: true, value: { ...latest, replayed: true } };
      }
      return { ok: true, value: { claim: {
        claimId: `claim-${command.periodKey}`, campaignId: command.campaignId, campaignRevision: revision.revision,
        ruleKey: command.ruleKey, actorUserId: command.actor.userId, target: command.target, source: command.source,
        periodKey: command.periodKey, requestKey: command.requestKey, createdAt: command.now ?? now,
      }, rewards: [], replayed: false } };
    }),
  } satisfies Pick<PromotionClaimsService, "getLatestForRule" | "preview" | "claim">;
  const clock = vi.fn(() => now);
  return { input, rule, revision, decision, campaigns, claims, clock,
    service: createPromotionCheckInsService({ campaigns, claims, now: clock }),
    setLatest(receipt: PromotionClaimReceipt) { latest = receipt; },
  };
}
