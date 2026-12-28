/** @aiPurpose Focused proof of revision-independent identity, limits and trusted eligibility decisions. */
import { describe, expect, test } from "vitest";
import type { CampaignRevision, PromotionClaimInput, PromotionUsage } from "../contracts";
import { promotionAdmissionKey, promotionClaimParameters, selectPromotionClaim, validPromotionClaimInput } from "./policy";

const NOW = Date.UTC(2026, 10, 1);

function fixture() {
  const input: PromotionClaimInput = {
    actor: { userId: "user-a", personalWorkspaceId: "personal-a", verified: true, suspended: false },
    target: { userId: "user-a", workspaceId: "personal-a" },
    campaignId: "campaign-a", ruleKey: "daily", source: { kind: "check_in", sourceId: "source-a" },
    requestKey: "request-a", periodKey: "day:2026-11-01",
  };
  const revision: CampaignRevision = { campaignId: input.campaignId, revision: 1, publishedAt: NOW - 1000,
    name: "Unit campaign", startsAt: NOW, endsAt: NOW + 86_400_000,
    limits: { campaignClaims: 10, userClaims: 3, userPeriodClaims: 1, budgetUnits: 100 },
    rules: [{ key: "daily", kind: "check_in", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: false,
      checkIn: { kind: "calendar_day", timeZone: "UTC" }, reward: { packageRef: { id: "unit-package", revision: 1 }, quantity: 1, budgetUnits: 10, delaySeconds: 0 } }] };
  const usage: PromotionUsage = { campaignClaims: 0, userClaims: 0, userPeriodClaims: 0, budgetUnits: 0 };
  return { input, revision, usage, enabled: true, budgetUnits: 10, eligibilityAt: NOW, state: "active" as const };
}

describe("Promotion admission policy", () => {
  test("simultaneous refusals retain actor, duplicate, campaign, period and budget priority", () => {
    const value = fixture();
    const refused = { ...value, enabled: false, state: "ended" as const, alreadyClaimed: true,
      input: { ...value.input, actor: { ...value.input.actor, suspended: true, verified: false },
        target: { userId: "other-user", workspaceId: "other-workspace" } } };
    expect(selectPromotionClaim(refused).failure?.code).toBe("suspended");
    refused.input.actor.suspended = false;
    expect(selectPromotionClaim(refused).failure?.code).toBe("disabled");
    refused.enabled = true;
    expect(selectPromotionClaim(refused).failure?.code).toBe("unverified");
    refused.input.actor.verified = true;
    expect(selectPromotionClaim(refused).failure?.code).toBe("target_mismatch");
    refused.input.target = value.input.target;
    expect(selectPromotionClaim(refused).failure?.code).toBe("already_claimed");
    refused.alreadyClaimed = false;
    expect(selectPromotionClaim(refused).failure?.code).toBe("ended");

    value.revision.rules[0].checkIn = { kind: "rolling", intervalSeconds: 3600 };
    const limited = { ...value, budgetUnits: 101, usage: { ...value.usage, userPeriodClaims: 1 } };
    expect(selectPromotionClaim(limited).failure?.code).toBe("invalid_input");
    limited.input.previousClaimId = null;
    expect(selectPromotionClaim(limited).failure?.code).toBe("limit_reached");
    limited.usage.userPeriodClaims = 0;
    expect(selectPromotionClaim(limited).failure?.code).toBe("budget_exhausted");
  });

  test("exclusive end and inclusive start share one selector", () => {
    const value = fixture();
    expect(selectPromotionClaim(value).eligible).toBe(true);
    expect(selectPromotionClaim({ ...value, eligibilityAt: NOW - 1 }).failure).toEqual({ code: "not_started", retryAt: NOW });
    expect(selectPromotionClaim({ ...value, eligibilityAt: value.revision.endsAt }).failure).toEqual({ code: "ended" });
  });

  test.each(["draft", "paused", "ended"] as const)("%s does not admit new claims", (state) => {
    expect(selectPromotionClaim({ ...fixture(), state }).eligible).toBe(false);
  });

  test("new-admission flag does not equate to Stripe availability", () => {
    expect(selectPromotionClaim({ ...fixture(), enabled: false }).failure?.code).toBe("disabled");
    expect(selectPromotionClaim(fixture()).eligible).toBe(true);
  });

  test("unverified and suspended actors cannot newly claim", () => {
    const value = fixture();
    expect(selectPromotionClaim({ ...value, input: { ...value.input, actor: { ...value.input.actor, verified: false } } }).failure?.code).toBe("unverified");
    expect(selectPromotionClaim({ ...value, input: { ...value.input, actor: { ...value.input.actor, suspended: true } } }).failure?.code).toBe("suspended");
  });

  test("an authoritative enrollment may fix a different personal beneficiary", () => {
    const value = fixture();
    const input = { ...value.input, target: { userId: "referrer", workspaceId: "referrer-personal" } };
    expect(selectPromotionClaim({ ...value, input }).failure?.code).toBe("target_mismatch");
    expect(selectPromotionClaim({ ...value, input, enrolledTarget: true }).eligible).toBe(true);
    expect(selectPromotionClaim({ ...value, input: { ...input, target: { ...input.target, resource: { kind: "project", id: "other" } } }, enrolledTarget: true }).eligible).toBe(false);
  });

  test.each(["campaignClaims", "userClaims", "userPeriodClaims"] as const)("%s hard cap rejects exactly at limit", (field) => {
    const value = fixture();
    expect(selectPromotionClaim({ ...value, usage: { ...value.usage, [field]: value.revision.limits[field] } }).failure?.code).toBe("limit_reached");
  });

  test("pending promise budget permits exact last unit and rejects overflow", () => {
    const value = fixture();
    expect(selectPromotionClaim({ ...value, usage: { ...value.usage, budgetUnits: 90 } }).eligible).toBe(true);
    expect(selectPromotionClaim({ ...value, usage: { ...value.usage, budgetUnits: 91 } }).failure?.code).toBe("budget_exhausted");
    expect(selectPromotionClaim({ ...value, budgetUnits: Number.MAX_SAFE_INTEGER + 1 }).eligible).toBe(false);
  });

  test("calendar business identity ignores source/request churn and revision changes", () => {
    const value = fixture();
    const rule = value.revision.rules[0];
    const key = promotionAdmissionKey({ input: value.input, rule });
    expect(promotionAdmissionKey({ input: { ...value.input, requestKey: "new", source: { kind: "check_in", sourceId: "new" } }, rule })).toBe(key);
    expect(promotionAdmissionKey({ input: { ...value.input, periodKey: "day:2026-11-02" }, rule })).not.toBe(key);
    expect(selectPromotionClaim({ ...value, alreadyClaimed: true }).failure?.code).toBe("already_claimed");
  });

  test("rolling interval and predecessor must both match", () => {
    const value = fixture();
    value.revision.rules[0].checkIn = { kind: "rolling", intervalSeconds: 3600 };
    expect(selectPromotionClaim(value).failure?.code).toBe("invalid_input");
    expect(selectPromotionClaim({ ...value, input: { ...value.input, previousClaimId: null } }).eligible).toBe(true);
    const latestClaim = { claimId: "prior", createdAt: NOW - 3_599_000 };
    expect(selectPromotionClaim({ ...value, input: { ...value.input, previousClaimId: "prior" }, latestClaim }).failure).toEqual({ code: "not_started", retryAt: NOW + 1000 });
    expect(selectPromotionClaim({ ...value, input: { ...value.input, previousClaimId: "stale" }, latestClaim, eligibilityAt: NOW + 1000 }).failure?.code).toBe("already_claimed");
    expect(selectPromotionClaim({ ...value, input: { ...value.input, previousClaimId: "prior" }, latestClaim, eligibilityAt: NOW + 1000 }).eligible).toBe(true);
  });

  test("registration and product conditions fail closed when trusted facts are missing", () => {
    const value = fixture();
    value.revision.rules[0].conditions.registeredAfter = NOW - 100;
    value.revision.rules[0].conditions.productRefs = [{ id: "allowed-product", revision: 2 }];
    expect(selectPromotionClaim(value).failure?.code).toBe("not_eligible");
    expect(selectPromotionClaim({ ...value, input: { ...value.input, registeredAt: NOW, productRef: { id: "allowed-product", revision: 2 } } }).eligible).toBe(true);
    expect(selectPromotionClaim({ ...value, input: { ...value.input, registeredAt: NOW, productRef: { id: "allowed-product", revision: 1 } } }).failure?.code).toBe("not_eligible");
  });

  test.each([
    { registeredAt: NOW - 1, eligible: false },
    { registeredAt: NOW, eligible: true },
    { registeredAt: NOW + 999, eligible: true },
    { registeredAt: NOW + 1000, eligible: false },
  ])("registration window is inclusive/exclusive at $registeredAt", ({ registeredAt, eligible }) => {
    const value = fixture();
    value.revision.rules[0].conditions.registeredAfter = NOW;
    value.revision.rules[0].conditions.registeredBefore = NOW + 1000;
    expect(selectPromotionClaim({ ...value, input: { ...value.input, registeredAt } }).eligible).toBe(eligible);
  });

  test("retry identity pins target/code/source while ignoring transient auth/clock flags", () => {
    const value = fixture();
    const original = promotionClaimParameters(value.input);
    expect(promotionClaimParameters({ ...value.input, now: NOW + 500, actor: { ...value.input.actor, suspended: true } })).toBe(original);
    expect(promotionClaimParameters({ ...value.input, actor: { ...value.input.actor, registeredAt: NOW } })).toBe(original);
    expect(promotionClaimParameters({ ...value.input, registeredAt: NOW })).not.toBe(original);
    expect(promotionClaimParameters({ ...value.input, codeId: "code-other" })).not.toBe(original);
    expect(promotionClaimParameters({ ...value.input, target: { ...value.input.target, workspaceId: "team-b" } })).not.toBe(original);
  });

  test("frozen registration facts take precedence over current actor facts", () => {
    const value = fixture();
    value.revision.rules[0].conditions.registeredAfter = NOW;
    const input = { ...value.input, actor: { ...value.input.actor, registeredAt: NOW - 1 }, registeredAt: NOW };
    expect(selectPromotionClaim({ ...value, input }).eligible).toBe(true);
    expect(selectPromotionClaim({ ...value, input: { ...input, actor: { ...input.actor, registeredAt: NOW }, registeredAt: NOW - 1 } }).failure?.code).toBe("not_eligible");
  });

  test.each([Number.NaN, Number.POSITIVE_INFINITY, -1, 0.5, Number.MAX_SAFE_INTEGER + 1])("invalid registration fact %s cannot bypass a window", (registeredAt) => {
    const value = fixture();
    value.revision.rules[0].conditions.registeredAfter = 0;
    expect(selectPromotionClaim({ ...value, input: { ...value.input, actor: { ...value.input.actor, registeredAt } } }).failure?.code).toBe("not_eligible");
  });

  test("oversized or unsupported identities stop before I/O", () => {
    const value = fixture();
    expect(validPromotionClaimInput(value.input)).toBe(true);
    expect(validPromotionClaimInput({ ...value.input, requestKey: "x".repeat(256) })).toBe(false);
    expect(validPromotionClaimInput({ ...value.input, now: -1 })).toBe(false);
  });
});
