/** @aiPurpose Map native Promotion dates to ISO transport values without changing business decisions. */
import type { CampaignRevision, CampaignTerms, PromotionCampaign, PromotionFailure, PromotionResult } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { CustomerPromotionCheckIn, CustomerPromotionOverview, CustomerPromotionReceipt, CustomerPromotionReferral, CustomerPromotionReward, CustomerPromotionRewardPromise } from "@xsaas/saas-server/modules/promotion/customer/contracts.ts";

import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { promotionCampaignResponseSchema, promotionCheckInResultSchema, promotionFailureResponseSchema, promotionOverviewResponseSchema, promotionReceiptResultSchema, promotionReferralResponseSchema, promotionRevisionResponseSchema, promotionRewardPromiseResponseSchema, promotionRewardResponseSchema, promotionTermsResponseSchema } from "@xsaas/saas-server/modules/api/schemas/promotion.schema.ts";

/** @aiPurpose Serialize a campaign draft and its immutable version identities. @aiUsage Admin API output only; no business qualification occurs here. */
export function promotionCampaignResponse(campaign: PromotionCampaign): z.output<typeof promotionCampaignResponseSchema> {
  return { ...campaign, draft: promotionTermsResponse(campaign.draft), createdAt: new Date(campaign.createdAt).toISOString(), updatedAt: new Date(campaign.updatedAt).toISOString() };
}

/** @aiPurpose Serialize a released campaign without rewriting its frozen terms. @aiUsage Admin publish and revision responses. */
export function promotionRevisionResponse(revision: CampaignRevision): z.output<typeof promotionRevisionResponseSchema> {
  return { ...promotionTermsResponse(revision), campaignId: revision.campaignId, revision: revision.revision, publishedAt: new Date(revision.publishedAt).toISOString() };
}

/** @aiPurpose Preserve an actionable native refusal and its original retry boundary. @aiUsage PromotionResult error branch. */
export function promotionFailureResponse(failure: PromotionFailure): z.output<typeof promotionFailureResponseSchema> {
  return { code: failure.code, ...(failure.retryAt === undefined ? {} : { retryAt: new Date(failure.retryAt).toISOString() }) };
}

/** @aiPurpose Serialize a safe customer reward promise. @aiUsage Input must already be the authorized customer projection. */
export function promotionRewardResponse(reward: CustomerPromotionReward): z.output<typeof promotionRewardResponseSchema> {
  return { ...promotionRewardPromiseResponse(reward), occurrence: reward.occurrence, assetExpiresAt: nullableIso(reward.assetExpiresAt), displayState: reward.displayState, fulfillmentIds: reward.fulfillmentIds };
}

/** @aiPurpose Serialize an already masked referral. @aiUsage Does not accept an internal referral registration record. */
export function promotionReferralResponse(referral: CustomerPromotionReferral): z.output<typeof promotionReferralResponseSchema> {
  return { displayName: referral.displayName, registeredAt: iso(referral.registeredAt), verifiedAt: nullableIso(referral.verifiedAt) };
}

/** @aiPurpose Preserve native check-in status and its server-derived next eligibility time. @aiUsage Customer status reads and overview offers. */
export function promotionCheckInResultResponse(result: PromotionResult<CustomerPromotionCheckIn>): z.output<typeof promotionCheckInResultSchema> {
  return result.ok ? { ok: true, value: { ...result.value,
    nextEligibleAt: nullableIso(result.value.nextEligibleAt), lastClaimAt: nullableIso(result.value.lastClaimAt),
    failure: result.value.failure ? promotionFailureResponse(result.value.failure) : undefined,
  } } : { ok: false, error: promotionFailureResponse(result.error) };
}

/** @aiPurpose Return accepted rewards without exposing claim/source/beneficiary identities. @aiUsage Check-in and redemption command results. */
export function promotionReceiptResultResponse(result: PromotionResult<CustomerPromotionReceipt>): z.output<typeof promotionReceiptResultSchema> {
  return result.ok ? { ok: true, value: { replayed: result.value.replayed, rewards: result.value.rewards.map(promotionRewardPromiseResponse) } }
    : { ok: false, error: promotionFailureResponse(result.error) };
}

/** @aiPurpose Serialize the authenticated customer's promotion center. @aiUsage Native projection owns privacy and qualification. */
export function promotionOverviewResponse(overview: CustomerPromotionOverview): z.output<typeof promotionOverviewResponseSchema> {
  return {
    referral: overview.referral.ok ? overview.referral : { ok: false, error: promotionFailureResponse(overview.referral.error) },
    referrals: { ...overview.referrals, items: overview.referrals.items.map(promotionReferralResponse) },
    onboarding: overview.onboarding.map((enrollment) => ({ ...enrollment, startsAt: iso(enrollment.startsAt), nextStartsAt: nullableIso(enrollment.nextStartsAt), endsAt: nullableIso(enrollment.endsAt) })),
    checkIns: { ...overview.checkIns, items: overview.checkIns.items.map((offer) => ({ ...offer, status: promotionCheckInResultResponse(offer.status) })) },
    rewards: { ...overview.rewards, items: overview.rewards.items.map(promotionRewardResponse) },
  };
}

/** @aiPurpose Serialize bounded campaign terms with ISO dates. @aiUsage Staff preview, draft and release response mappers. */
export function promotionTermsResponse(terms: CampaignTerms): z.output<typeof promotionTermsResponseSchema> {
  return { ...terms, startsAt: new Date(terms.startsAt).toISOString(), endsAt: new Date(terms.endsAt).toISOString(), rules: terms.rules.map((rule) => ({
    ...rule,
    conditions: { ...rule.conditions,
      registeredAfter: rule.conditions.registeredAfter === undefined ? undefined : new Date(rule.conditions.registeredAfter).toISOString(),
      registeredBefore: rule.conditions.registeredBefore === undefined ? undefined : new Date(rule.conditions.registeredBefore).toISOString(),
    },
  })) };
}

function promotionRewardPromiseResponse(reward: CustomerPromotionRewardPromise): z.output<typeof promotionRewardPromiseResponseSchema> {
  return { rewardId: reward.rewardId, campaignId: reward.campaignId, campaignRevision: reward.campaignRevision, ruleKey: reward.ruleKey,
    packageRef: reward.packageRef, quantity: reward.quantity, startsAt: iso(reward.startsAt), expiresAt: nullableIso(reward.expiresAt), status: reward.status };
}

function iso(time: number): string {
  return new Date(time).toISOString();
}

function nullableIso(time: number | null): string | null {
  return time === null ? null : iso(time);
}
