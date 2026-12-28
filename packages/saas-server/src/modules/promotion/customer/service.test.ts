/** @aiPurpose Exercise real customer composition with native boundaries and no App Router or Stripe dependency. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  actor: vi.fn(), freshActor: vi.fn(), summary: vi.fn(), referrals: vi.fn(), progress: vi.fn(), published: vi.fn(),
  rewards: vi.fn(), checkIn: vi.fn(), claim: vi.fn(), redeem: vi.fn(),
}));
vi.mock("server-only", () => ({}));
import { createPromotionCustomerService } from "./service";
import { promotionOverviewResponse } from "@xsaas/saas-server/runtime/http/routes/promotion/promotion-response.ts";
import { promotionOverviewResponseSchema } from "@xsaas/saas-server/modules/api/schemas/promotion.schema.ts";
import type { OnboardingProgress } from "../onboarding/contracts";
import type { PromotionActor } from "../contracts";
const service = createPromotionCustomerService({
  access: { readActor: mocks.actor, requireActor: mocks.freshActor },
  campaigns: { listPublished: mocks.published }, checkIns: { getStatus: mocks.checkIn, claim: mocks.claim },
  codes: { redeem: mocks.redeem }, onboarding: { listMyProgress: mocks.progress },
  referrals: { getMySummary: mocks.summary, listMyReferrals: mocks.referrals }, rewards: { listMine: mocks.rewards },
});
const actor: PromotionActor = { userId: "authenticated", personalWorkspaceId: "personal", verified: true, suspended: false, registeredAt: 1000 };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.actor.mockResolvedValue(actor);
  mocks.freshActor.mockResolvedValue(actor);
  mocks.summary.mockResolvedValue({ ok: true, value: { code: "share", codeActive: true, registered: 2, verified: 1 } });
  mocks.referrals.mockResolvedValue({ items: [{ referralId: "private", displayName: "A***", registeredAt: 1000, verifiedAt: null }], nextCursor: "referral-next" });
  mocks.progress.mockResolvedValue([{
    enrollment: { campaignId: "welcome", campaignRevision: 1, ruleKey: "gift", startsAt: 1000, claimId: "private-claim", rejectionCode: null, sourceId: "private-source" },
    planned: 120, succeeded: 15, pending: 105, blocked: 0, canceled: 0, nextStartsAt: 2000, endsAt: 9000,
  }]);
  mocks.published.mockResolvedValue({ items: [{ campaignId: "daily", name: "Daily", rules: [{ key: "check", kind: "check_in" }] }], nextCursor: "offer-next" });
  mocks.checkIn.mockResolvedValue({ ok: true, value: { campaignId: "daily", ruleKey: "check", eligible: true, periodKey: "private-period", nextEligibleAt: null, lastClaimAt: null, currentClaim: null } });
  mocks.rewards.mockResolvedValue({ items: [], nextCursor: null });
});

describe("native customer composition", () => {
  it("reads full native gift progress independently of a paged reward list", async () => {
    const result = await service.getOverview({ rewardCursor: "rewards-after", referralCursor: "referrals-after", checkInCursor: "offers-after" });
    expect(result.onboarding[0]).toMatchObject({ planned: 120, succeeded: 15, pending: 105, admission: "accepted" });
    expect(mocks.progress).toHaveBeenCalledOnce();
    expect(mocks.progress).toHaveBeenCalledWith({ actor });
    expect(mocks.published).toHaveBeenCalledWith({ kind: "check_in", page: { limit: 10, cursor: "offers-after" } });
    expect(mocks.rewards).toHaveBeenCalledWith({ actor, page: { limit: 10, cursor: "rewards-after" } });
    expect(mocks.referrals).toHaveBeenCalledWith({ actor, page: { limit: 10, cursor: "referrals-after" } });
    expect(JSON.stringify(result)).not.toMatch(/private-|periodKey|sourceId|targetUserId/);
  });

  it("reauthorizes each bearer read rather than retaining an earlier principal's actor", async () => {
    await service.getOverview();
    const other = { ...actor, userId: "second-user", personalWorkspaceId: "second-personal" };
    mocks.actor.mockResolvedValue(other);
    await service.getOverview();
    expect(mocks.summary).toHaveBeenLastCalledWith({ actor: other });
  });

  it.each(["disabled", "not_active", "not_ready", "not_eligible", "already_claimed", "limit_reached", "budget_exhausted"] as const)("preserves the safe %s newcomer refusal through overview and API validation", async (rejectionCode) => {
    mocks.progress.mockResolvedValue([onboardingProgress({ rejectionCode })]);
    const overview = await service.getOverview();
    expect(overview.onboarding).toEqual([expect.objectContaining({ admission: "rejected", rejectionCode, planned: 0, succeeded: 0 })]);
    const response = promotionOverviewResponseSchema.parse(promotionOverviewResponse(overview));
    expect(response.onboarding).toEqual([expect.objectContaining({ admission: "rejected", rejectionCode, startsAt: new Date(1000).toISOString() })]);
    expect(JSON.stringify(response.onboarding)).not.toMatch(/private-|sourceId|targetUserId|workspaceId|claimId|enrollmentId/);
    expect(mocks.claim).not.toHaveBeenCalled();
  });

  it("keeps exhausted budget distinct from a not-ready refusal without inventing a retry policy", async () => {
    mocks.progress.mockResolvedValue([
      onboardingProgress({ rejectionCode: "budget_exhausted" }),
      onboardingProgress({ rejectionCode: "not_ready" }),
    ]);
    const response = promotionOverviewResponseSchema.parse(promotionOverviewResponse(await service.getOverview()));
    expect(response.onboarding).toMatchObject([
      { admission: "rejected", rejectionCode: "budget_exhausted" },
      { admission: "rejected", rejectionCode: "not_ready" },
    ]);
    expect(response.onboarding.every((gift) => !("retryAt" in gift) && !("retryable" in gift))).toBe(true);
  });

  it.each(["target_mismatch", "not_found", "request_conflict", "invalid_input", "revision_conflict", "SQLITE_ERROR private-user private-source"])("withholds internal or unknown newcomer reason %s", async (rejectionCode) => {
    mocks.progress.mockResolvedValue([onboardingProgress({ rejectionCode })]);
    const overview = await service.getOverview();
    expect(overview.onboarding[0].admission).toBe("rejected");
    expect(overview.onboarding[0]).not.toHaveProperty("rejectionCode");
    const response = promotionOverviewResponseSchema.parse(promotionOverviewResponse(overview));
    expect(response.onboarding[0]).not.toHaveProperty("rejectionCode");
    expect(JSON.stringify(response.onboarding)).not.toContain(rejectionCode);
    expect(promotionOverviewResponseSchema.safeParse({ ...response, onboarding: [{ ...response.onboarding[0], rejectionCode }] }).success).toBe(false);
  });

  it.each([
    { claimId: null, rejectionCode: null, admission: "pending" },
    { claimId: "private-claim", rejectionCode: null, admission: "accepted" },
    { claimId: "private-claim", rejectionCode: "budget_exhausted", admission: "accepted" },
  ])("keeps $admission with claim=$claimId and previous refusal=$rejectionCode", async ({ claimId, rejectionCode, admission }) => {
    mocks.progress.mockResolvedValue([onboardingProgress({ claimId, rejectionCode })]);
    const response = promotionOverviewResponseSchema.parse(promotionOverviewResponse(await service.getOverview()));
    expect(response.onboarding[0]).toMatchObject({ admission });
    expect(response.onboarding[0]).not.toHaveProperty("rejectionCode");
  });

  it("keeps native local reward history callable without a checkout/provider service", async () => {
    await expect(service.listRewards({ limit: 5 })).resolves.toEqual({ items: [], nextCursor: null });
    expect(mocks.rewards).toHaveBeenCalledWith({ actor, page: { limit: 5 } });
  });

  it("turns a rejected native cursor into an actionable input refusal without swallowing store failure", async () => {
    mocks.rewards.mockRejectedValueOnce(new Error("promotion_invalid_cursor"));
    await expect(service.listRewards({ cursor: "invalid" })).rejects.toMatchObject({ code: "BAD_REQUEST", messageKey: "Client.Promotion.Customer.failures.invalid_input" });
    mocks.rewards.mockRejectedValueOnce(new Error("store unavailable"));
    await expect(service.listRewards()).rejects.toThrow("store unavailable");
  });

  it("injects fresh auth and preserves redemption request identity on retry", async () => {
    mocks.redeem.mockResolvedValue({ ok: false, error: { code: "not_ready" } });
    const input = { code: "Reward-AbC", requestKey: "same-key" };
    await service.redeemCode(input);
    await service.redeemCode(input);
    expect(mocks.freshActor).toHaveBeenCalledTimes(2);
    expect(mocks.redeem).toHaveBeenNthCalledWith(1, { actor, ...input });
    expect(mocks.redeem).toHaveBeenNthCalledWith(2, { actor, ...input });
  });

  it("never forwards customer clock/source overrides to native eligibility", async () => {
    const input = { campaignId: "daily", ruleKey: "check", now: 1 };
    await expect(service.claimCheckIn(input)).rejects.toThrow();
    expect(mocks.freshActor).not.toHaveBeenCalled();
    expect(mocks.claim).not.toHaveBeenCalled();
  });
});

function onboardingProgress({ claimId = null, rejectionCode = null }: { claimId?: string | null; rejectionCode?: string | null } = {}): OnboardingProgress {
  return {
    enrollment: {
      enrollmentId: "private-enrollment", userId: actor.userId, campaignId: "welcome", campaignRevision: 1,
      ruleKey: "gift", sourceKind: "onboarding", sourceId: "private-source", targetUserId: actor.userId,
      targetWorkspaceId: actor.personalWorkspaceId, startsAt: 1000, createdAt: 1000,
      claimId, rejectionCode, paymentsUntil: null,
    },
    planned: 0, succeeded: 0, pending: 0, blocked: 0, canceled: 0, nextStartsAt: null, endsAt: null,
  };
}
