/** @aiPurpose Shared Promotion domain values and trusted service boundaries. */
import type { BillingTarget, DefinitionRef } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { ReferralPaymentRule } from "./referral-payments/contracts";

/** @aiPurpose Actor resolved by the calling auth/fact adapter. @aiUsage Never accept these facts from browser input. */
export interface PromotionActor {
  userId: string;
  verified: boolean;
  suspended: boolean;
  personalWorkspaceId: string;
  /** Original account creation time in milliseconds; absent means the trusted adapter has no registration fact. */
  registeredAt?: number;
}

/** @aiPurpose Fixed personal beneficiary. @aiUsage Resolve ownership before issuing a trusted command. */
export interface PromotionTarget extends BillingTarget { userId: string }

export type CampaignKind = "onboarding" | "referral_registration" | "referral_payment" | "check_in" | "redeem_package" | "checkout_discount";
export type CampaignState = "draft" | "active" | "paused" | "ended";
export type PromotionFailureCode = "disabled" | "unverified" | "suspended" | "target_mismatch" | "not_found" | "not_active" | "not_started" | "ended" | "not_eligible" | "already_claimed" | "request_conflict" | "limit_reached" | "budget_exhausted" | "not_ready" | "invalid_input" | "revision_conflict";

/** @aiPurpose Stable domain refusal. @aiUsage Surface adapters translate code, never internal details. */
export interface PromotionFailure { code: PromotionFailureCode; retryAt?: number }
export type PromotionResult<T> = { ok: true; value: T } | { ok: false; error: PromotionFailure };

/** @aiPurpose Integer limits fixed by a released campaign. @aiUsage Budget units describe reserved reward cost, not a wallet balance. */
interface PromotionLimits {
  campaignClaims: number;
  userClaims: number;
  userPeriodClaims: number;
  budgetUnits: number;
}

/** @aiPurpose Snapshot of a bounded package award. @aiUsage expiresAt is an optional grant window; Catalog owns individual credit expiry. */
export interface PromotionRewardTerms {
  packageRef: DefinitionRef;
  quantity: number;
  budgetUnits: number;
  delaySeconds: number;
  validitySeconds?: number;
}

/** @aiPurpose Finite recurring promise anchored at enrollment. @aiUsage Rewards expands once into stable occurrence identities. */
export interface PromotionSchedule {
  interval: "day" | "week" | "month" | "year";
  every: number;
  occurrences: number;
  endsAfterSeconds?: number;
}

/** @aiPurpose Supported condition vocabulary. @aiUsage Runtime evaluates all conditions; no arbitrary expressions. */
export interface PromotionConditions {
  verifiedOnly: boolean;
  personalOnly: boolean;
  registeredAfter?: number;
  registeredBefore?: number;
  /** Generic purchase filter; new releases support this only for checkout_discount. */
  productRefs?: DefinitionRef[];
}

/** @aiPurpose Stable rule identity and immutable terms. @aiUsage Keep key unchanged across revisions to preserve claim uniqueness. */
export interface PromotionRule {
  key: string;
  kind: CampaignKind;
  conditions: PromotionConditions;
  reward?: PromotionRewardTerms;
  schedule?: PromotionSchedule;
  checkIn?: { kind: "calendar_day"; timeZone: string } | { kind: "rolling"; intervalSeconds: number };
  combinesWithReferral: boolean;
  referralPayment?: ReferralPaymentRule;
  checkoutDiscount?: { resourceOperationId: string; sessionGraceSeconds: number };
}

/** @aiPurpose Draft/published domain representation. @aiUsage Millisecond timestamps use an exclusive endsAt boundary. */
export interface CampaignTerms {
  name: string;
  startsAt: number;
  endsAt: number;
  limits: PromotionLimits;
  rules: PromotionRule[];
}
export interface CampaignRevision extends CampaignTerms { campaignId: string; revision: number; publishedAt: number }
export interface PromotionCampaign {
  campaignId: string;
  state: CampaignState;
  draft: CampaignTerms;
  draftVersion: number;
  activeRevision: number | null;
  createdAt: number;
  updatedAt: number;
}

/** @aiPurpose Durable business source identity. @aiUsage sourceId names a canonical fact; revision never scopes uniqueness. */
export interface PromotionSource {
  kind: "verification" | "referral_registration" | "payment" | "check_in" | "redemption" | "onboarding";
  sourceId: string;
}
export interface PromotionUsage { campaignClaims: number; userClaims: number; userPeriodClaims: number; budgetUnits: number }

/** @aiPurpose Immutable reward decision persisted before Billing calls. @aiUsage Replay rewardId, target, package and startsAt unchanged. */
export interface PromotionReward {
  rewardId: string;
  claimId: string;
  campaignId: string;
  campaignRevision: number;
  ruleKey: string;
  source: PromotionSource;
  target: PromotionTarget;
  packageRef: DefinitionRef;
  quantity: number;
  budgetUnits: number;
  startsAt: number;
  expiresAt: number | null;
  status: "pending" | "processing" | "succeeded" | "blocked" | "canceled";
  createdAt: number;
}
export interface PromotionClaim {
  claimId: string;
  campaignId: string;
  campaignRevision: number;
  ruleKey: string;
  actorUserId: string;
  target: PromotionTarget;
  source: PromotionSource;
  periodKey: string;
  requestKey: string;
  createdAt: number;
}
export interface PromotionClaimReceipt { claim: PromotionClaim; rewards: PromotionReward[]; replayed: boolean }

/** @aiPurpose Trusted admission command shared by engagement and commerce. @aiUsage periodKey is server-derived, sourceId canonical, now supplied only by trusted clock adapters. */
export interface PromotionClaimInput {
  actor: PromotionActor;
  target: PromotionTarget;
  campaignId: string;
  ruleKey: string;
  source: PromotionSource;
  requestKey: string;
  periodKey: string;
  /** Frozen registration/enrollment fact takes precedence over the actor's live account fact. */
  registeredAt?: number;
  productRef?: DefinitionRef;
  enrollmentId?: string;
  codeId?: string;
  previousClaimId?: string | null;
  now?: number;
}
export interface PromotionDecision { eligible: boolean; failure?: PromotionFailure; revision: CampaignRevision; rule: PromotionRule; usage: PromotionUsage }
export interface PromotionPageInput { limit?: number; cursor?: string }
export interface PromotionPage<T> { items: T[]; nextCursor: string | null }

/** @aiPurpose Authorize a payment award from one current durable decision. @aiUsage Authorization is transient; replays keep immutable source/award parameters across receipt versions. */
export interface PromotionFactClaimInput extends PromotionClaimInput {
  reward: PromotionRewardTerms;
  sourceOccurredAt: number;
  factAuthorization: { receiptIdentity: string; receiptVersion: number };
}

/** @aiPurpose Callable core boundary. @aiUsage Preview and claim share policy; claim rechecks D1 limits atomically. */
export interface PromotionClaimsService {
  preview(input: PromotionClaimInput): Promise<PromotionResult<PromotionDecision>>;
  claim(input: PromotionClaimInput): Promise<PromotionResult<PromotionClaimReceipt>>;
  claimFromFact(input: PromotionFactClaimInput): Promise<PromotionResult<PromotionClaimReceipt>>;
  getMine(input: { actor: PromotionActor; claimId: string }): Promise<PromotionClaimReceipt | null>;
  listMine(input: { actor: PromotionActor; page?: PromotionPageInput }): Promise<PromotionPage<PromotionClaim>>;
  getLatestForRule(input: { actor: PromotionActor; campaignId: string; ruleKey: string }): Promise<PromotionClaimReceipt | null>;
}
export interface PromotionCampaignsService {
  previewDraft(input: { terms: CampaignTerms }): Promise<PromotionResult<{ terms: CampaignTerms }>>;
  createDraft(input: { terms: CampaignTerms; now?: number }): Promise<PromotionResult<PromotionCampaign>>;
  updateDraft(input: { campaignId: string; expectedVersion: number; terms: CampaignTerms; now?: number }): Promise<PromotionResult<PromotionCampaign>>;
  publish(input: { campaignId: string; expectedVersion: number; now?: number }): Promise<PromotionResult<CampaignRevision>>;
  setState(input: { campaignId: string; state: "active" | "paused" | "ended"; now?: number }): Promise<PromotionResult<PromotionCampaign>>;
  get(input: { campaignId: string }): Promise<PromotionCampaign | null>;
  getRevision(input: { campaignId: string; revision?: number }): Promise<CampaignRevision | null>;
  list(input: { page?: PromotionPageInput }): Promise<PromotionPage<PromotionCampaign>>;
  listPublished(input: { kind?: CampaignKind; page?: PromotionPageInput; now?: number }): Promise<PromotionPage<CampaignRevision>>;
}
