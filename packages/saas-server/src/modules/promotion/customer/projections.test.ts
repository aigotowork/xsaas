/** @aiPurpose Pin customer identity/privacy allowlists and strict business-only command boundaries. */
import { describe, expect, it } from "vitest";
import { promotionCustomerCheckInSchema, promotionCustomerOverviewSchema, promotionCustomerRedemptionSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-customer.ts";
import type { PromotionClaimReceipt } from "../contracts";
import { toCustomerPromotionCheckIn, toCustomerPromotionReceipt, toCustomerPromotionReferral, toCustomerPromotionReward } from "./projections";

describe("customer promotion privacy boundary", () => {
  it("removes source, beneficiary, provider data and nested package metadata from observed rewards", () => {
    const native = {
      rewardId: "reward", campaignId: "campaign", campaignRevision: 1, ruleKey: "welcome", occurrence: 0,
      packageRef: { id: "package", revision: 2, owner: "private" }, quantity: 1,
      startsAt: 1000, expiresAt: null, assetExpiresAt: 9000,
      status: "succeeded" as const, displayState: "partially_reversed" as const, fulfillmentIds: ["fulfillment"],
      source: { sourceId: "invitee-order", kind: "payment" }, target: { userId: "other-user", workspaceId: "other-space" },
      providerPayload: { email: "other@example.test" },
    };
    expect(toCustomerPromotionReward(native)).toEqual({
      rewardId: "reward", campaignId: "campaign", campaignRevision: 1, ruleKey: "welcome", occurrence: 0,
      packageRef: { id: "package", revision: 2 }, quantity: 1,
      startsAt: 1000, expiresAt: null, assetExpiresAt: 9000,
      status: "succeeded", displayState: "partially_reversed", fulfillmentIds: ["fulfillment"],
    });
  });

  it("never serializes current claim, period identity or native failure metadata", () => {
    const status = {
      campaignId: "campaign", ruleKey: "daily", eligible: false, nextEligibleAt: 2000, lastClaimAt: 1000,
      periodKey: "private-period", currentClaim: null,
      failure: { code: "already_claimed" as const, retryAt: 2000, actor: "private-user" },
    };
    expect(toCustomerPromotionCheckIn({ ok: true, value: status })).toEqual({ ok: true, value: {
      campaignId: "campaign", ruleKey: "daily", eligible: false, nextEligibleAt: 2000, lastClaimAt: 1000,
      failure: { code: "already_claimed", retryAt: 2000 },
    } });
  });

  it("retains masked referral facts without attribution identifiers", () => {
    const native = { referralId: "private-registration", displayName: "A***", registeredAt: 1000, verifiedAt: null, userId: "private-user", email: "private@example.test" };
    expect(toCustomerPromotionReferral(native)).toEqual({ displayName: "A***", registeredAt: 1000, verifiedAt: null });
  });

  it("distinguishes accepted promises from observed Billing state", () => {
    const receipt: PromotionClaimReceipt = {
      claim: {
        claimId: "claim", campaignId: "campaign", campaignRevision: 1, ruleKey: "gift", actorUserId: "actor",
        target: { userId: "actor", workspaceId: "personal" }, source: { kind: "redemption", sourceId: "secret-code" },
        periodKey: "period", requestKey: "request", createdAt: 1000,
      },
      rewards: [{
        rewardId: "reward", claimId: "claim", campaignId: "campaign", campaignRevision: 1, ruleKey: "gift",
        target: { userId: "actor", workspaceId: "personal" }, source: { kind: "redemption", sourceId: "secret-code" },
        packageRef: { id: "package", revision: 1 }, quantity: 1, budgetUnits: 10, startsAt: 1000,
        expiresAt: null, status: "pending", createdAt: 1000,
      }], replayed: true,
    };
    const result = toCustomerPromotionReceipt({ ok: true, value: receipt });
    expect(result.ok && result.value.replayed).toBe(true);
    expect(result.ok && result.value.rewards[0].status).toBe("pending");
    expect(JSON.stringify(result)).not.toMatch(/sourceId|secret-code|target|claimId|requestKey|budgetUnits|displayState/);
  });
});

describe("customer business-only inputs", () => {
  it.each(["actor", "now", "sourceId", "target", "userId", "personalWorkspaceId"])("rejects a forged %s on each public command", (field) => {
    expect(promotionCustomerCheckInSchema.safeParse({ campaignId: "campaign", ruleKey: "daily", [field]: "forged" }).success).toBe(false);
    expect(promotionCustomerRedemptionSchema.safeParse({ code: "Gift", requestKey: "original-key", [field]: "forged" }).success).toBe(false);
    expect(promotionCustomerOverviewSchema.safeParse({ [field]: "forged" }).success).toBe(false);
  });

  it("preserves code case and the original bounded redemption identity", () => {
    expect(promotionCustomerRedemptionSchema.parse({ code: " Gift-AbC ", requestKey: "same-key" })).toEqual({ code: "Gift-AbC", requestKey: "same-key" });
    expect(promotionCustomerRedemptionSchema.safeParse({ code: "Gift", requestKey: "x".repeat(129) }).success).toBe(false);
  });
});
