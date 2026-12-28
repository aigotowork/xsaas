/** @aiPurpose Explicitly allowlist customer promotion fields at every native boundary. */
import type { PromotionClaimReceipt, PromotionResult } from "../contracts";
import type { CheckInStatus } from "../check-ins/contracts";
import type { ReferralListItem } from "../referrals/contracts";
import type { OnboardingProgress } from "../onboarding/contracts";
import { CUSTOMER_ONBOARDING_REJECTION_CODES, type CustomerPromotionCheckIn, type CustomerPromotionOnboarding, type CustomerPromotionReceipt, type CustomerPromotionReferral, type CustomerPromotionReward, type CustomerPromotionRewardPromise } from "./contracts";

/** @aiPurpose Preserve observed admission and safe refusal reasons without exposing enrollment identity. @aiUsage A linked claim wins over stale refusals; disclosure does not classify recovery or promise delivery. */
export function toCustomerPromotionOnboarding(progress: OnboardingProgress): CustomerPromotionOnboarding {
  const { enrollment } = progress;
  const rejectionCode = CUSTOMER_ONBOARDING_REJECTION_CODES.find((code) => code === enrollment.rejectionCode);
  return {
    campaignId: enrollment.campaignId,
    campaignRevision: enrollment.campaignRevision,
    ruleKey: enrollment.ruleKey,
    startsAt: enrollment.startsAt,
    planned: progress.planned,
    succeeded: progress.succeeded,
    pending: progress.pending,
    blocked: progress.blocked,
    canceled: progress.canceled,
    admission: enrollment.claimId ? "accepted" : enrollment.rejectionCode ? "rejected" : "pending",
    ...(!enrollment.claimId && rejectionCode ? { rejectionCode } : {}),
    nextStartsAt: progress.nextStartsAt,
    endsAt: progress.endsAt,
  };
}

/** @aiPurpose Keep beneficiary, source and provider data out of a customer reward. @aiUsage Use for native rewards and pending claim receipts alike. */
export function toCustomerPromotionReward(reward: CustomerPromotionReward): CustomerPromotionReward {
  return {
    ...toCustomerPromotionRewardPromise(reward),
    occurrence: reward.occurrence,
    assetExpiresAt: reward.assetExpiresAt,
    displayState: reward.displayState,
    fulfillmentIds: [...reward.fulfillmentIds],
  };
}

function toCustomerPromotionRewardPromise(reward: CustomerPromotionRewardPromise): CustomerPromotionRewardPromise {
  return {
    rewardId: reward.rewardId,
    campaignId: reward.campaignId,
    campaignRevision: reward.campaignRevision,
    ruleKey: reward.ruleKey,
    packageRef: { id: reward.packageRef.id, revision: reward.packageRef.revision },
    quantity: reward.quantity,
    startsAt: reward.startsAt,
    expiresAt: reward.expiresAt,
    status: reward.status,
  };
}

/** @aiPurpose Strip a native admission receipt down to own reward promises. @aiUsage Never serialize the claim or its business source. */
export function toCustomerPromotionReceipt(result: PromotionResult<PromotionClaimReceipt>): PromotionResult<CustomerPromotionReceipt> {
  return result.ok
    ? { ok: true, value: { replayed: result.value.replayed, rewards: result.value.rewards.map(toCustomerPromotionRewardPromise) } }
    : { ok: false, error: { code: result.error.code, ...(result.error.retryAt === undefined ? {} : { retryAt: result.error.retryAt }) } };
}

/** @aiPurpose Present a check-in without its current claim's internal evidence. @aiUsage Preserve the native eligibility and timing unchanged. */
export function toCustomerPromotionCheckIn(result: PromotionResult<CheckInStatus>): PromotionResult<CustomerPromotionCheckIn> {
  if (!result.ok) {
    return { ok: false, error: { code: result.error.code, ...(result.error.retryAt === undefined ? {} : { retryAt: result.error.retryAt }) } };
  }
  const value = result.value;
  return { ok: true, value: {
    campaignId: value.campaignId,
    ruleKey: value.ruleKey,
    eligible: value.eligible,
    nextEligibleAt: value.nextEligibleAt,
    lastClaimAt: value.lastClaimAt,
    ...(value.failure ? { failure: { code: value.failure.code, ...(value.failure.retryAt === undefined ? {} : { retryAt: value.failure.retryAt }) } } : {}),
  } };
}

/** @aiPurpose Keep masked referral history free of account and attribution IDs. @aiUsage The referral service owns masking; this mapper must never enrich it. */
export function toCustomerPromotionReferral(referral: ReferralListItem): CustomerPromotionReferral {
  return { displayName: referral.displayName, registeredAt: referral.registeredAt, verifiedAt: referral.verifiedAt };
}
