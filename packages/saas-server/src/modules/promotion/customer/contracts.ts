/** @aiPurpose Define customer projections that exclude attribution, identity and provider internals. */
import type { PromotionCustomerOverviewInput, PromotionCustomerPageInput, PromotionCustomerCheckInInput, PromotionCustomerRedemptionInput } from "@xsaas/saas-server/modules/promotion/schemas/promotion-customer.ts";
import type { DefinitionRef } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { PromotionFailure, PromotionFailureCode, PromotionPage, PromotionResult, PromotionReward } from "../contracts";
import type { ReferralSummary } from "../referrals/contracts";
import type { PromotionRewardSummary } from "../rewards/contracts";

/** @aiPurpose Allow customer-safe newcomer refusal reasons. @aiUsage This list controls disclosure, never retry or eligibility policy. */
export const CUSTOMER_ONBOARDING_REJECTION_CODES = [
  "disabled", "not_active", "not_ready", "not_eligible", "already_claimed", "limit_reached", "budget_exhausted",
] as const satisfies readonly PromotionFailureCode[];

/** @aiPurpose Describe one original reward promise without a purchase or beneficiary identity. @aiUsage Delivery state is a durable fact; expiresAt is the promotion window, not a wallet balance. */
export interface CustomerPromotionRewardPromise {
  rewardId: string;
  campaignId: string;
  campaignRevision: number;
  ruleKey: string;
  packageRef: DefinitionRef;
  quantity: number;
  startsAt: number;
  expiresAt: number | null;
  status: PromotionReward["status"];
}

/** @aiPurpose Add actual Billing asset facts to a reward promise. @aiUsage displayState and assetExpiresAt come from the native reward query, including partial reversals. */
export interface CustomerPromotionReward extends CustomerPromotionRewardPromise {
  occurrence: number;
  assetExpiresAt: number | null;
  displayState: PromotionRewardSummary["displayState"];
  fulfillmentIds: string[];
}

/** @aiPurpose Show a masked referral without exposing its account or orders. @aiUsage Names arrive masked by the native referral projection. */
export interface CustomerPromotionReferral {
  displayName: string;
  registeredAt: number;
  verifiedAt: number | null;
}

/** @aiPurpose Present native eligibility without leaking claim/source/request identities. @aiUsage A disabled button is advisory; every mutation rechecks the native policy. */
export interface CustomerPromotionCheckIn {
  campaignId: string;
  ruleKey: string;
  eligible: boolean;
  nextEligibleAt: number | null;
  lastClaimAt: number | null;
  failure?: PromotionFailure;
}

/** @aiPurpose Return a safe receipt after an idempotent native admission. @aiUsage Accepted rewards may remain pending; a successful claim does not prove Billing delivery. */
export interface CustomerPromotionReceipt {
  replayed: boolean;
  rewards: CustomerPromotionRewardPromise[];
}

/** @aiPurpose Describe a published check-in offer with its native current state. @aiUsage Draft fields and campaign budgets stay private. */
export interface CustomerPromotionCheckInOffer {
  name: string;
  campaignId: string;
  ruleKey: string;
  status: PromotionResult<CustomerPromotionCheckIn>;
}

/** @aiPurpose Show fixed newcomer terms and durable reward progress. @aiUsage rejected means the last admission was refused, not that recovery ended; only safe rejection codes are disclosed. */
export interface CustomerPromotionOnboarding {
  campaignId: string;
  campaignRevision: number;
  ruleKey: string;
  startsAt: number;
  planned: number;
  succeeded: number;
  pending: number;
  blocked: number;
  canceled: number;
  admission: "pending" | "accepted" | "rejected";
  rejectionCode?: (typeof CUSTOMER_ONBOARDING_REJECTION_CODES)[number];
  nextStartsAt: number | null;
  endsAt: number | null;
}

/** @aiPurpose Supply one authenticated customer's promotion workspace. @aiUsage All subqueries use the same live actor and include local rewards independently of Stripe. */
export interface CustomerPromotionOverview {
  referral: PromotionResult<ReferralSummary>;
  referrals: PromotionPage<CustomerPromotionReferral>;
  onboarding: CustomerPromotionOnboarding[];
  checkIns: PromotionPage<CustomerPromotionCheckInOffer>;
  rewards: PromotionPage<CustomerPromotionReward>;
}

/** @aiPurpose Authenticated personal facade; caller inputs never select actor, clock or source identity. */
export interface PromotionCustomerService {
  getOverview(input?: PromotionCustomerOverviewInput): Promise<CustomerPromotionOverview>;
  listRewards(input?: PromotionCustomerPageInput): Promise<PromotionPage<CustomerPromotionReward>>;
  listReferrals(input?: PromotionCustomerPageInput): Promise<PromotionPage<CustomerPromotionReferral>>;
  getCheckIn(input: PromotionCustomerCheckInInput): Promise<PromotionResult<CustomerPromotionCheckIn>>;
  claimCheckIn(input: PromotionCustomerCheckInInput): Promise<PromotionResult<CustomerPromotionReceipt>>;
  redeemCode(input: PromotionCustomerRedemptionInput): Promise<PromotionResult<CustomerPromotionReceipt>>;
}
