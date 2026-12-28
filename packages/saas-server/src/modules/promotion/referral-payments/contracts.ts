/** @aiPurpose Frozen referral payment terms, trusted evidence and recoverable award boundaries. */
import type { ReferralPaymentRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import type { DefinitionRef } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { PaymentHistoryCoverage, PaymentHistoryProgress, TrustedPaymentSnapshot, TrustedPaymentEvidence } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import type { PromotionFailure, PromotionRewardTerms, PromotionTarget } from "../contracts";

/** Fixed terms belong to the enrolled campaign revision, never the current price. */
export interface ReferralPaymentRule {
  firstPayments: number;
  paymentWindowSeconds: number;
  waitingSeconds: number;
  combinesWithDiscount: boolean;
  productRefs: DefinitionRef[];
  reward:
    | { kind: "fixed_package"; terms: PromotionRewardTerms }
    | {
      kind: "amount_ratio";
      packageRef: DefinitionRef;
      currency: string;
      quantityNumerator: number;
      minorDenominator: number;
      maximumQuantity: number;
      budgetUnitsPerQuantity: number;
      validitySeconds?: number;
    };
}

/** Commerce's trusted projection. Null cash/refund/discount is unknown, never zero. */
export interface ReferralPaymentEvidence extends ProviderScope {
  canonicalPaymentId: string;
  buyerUserId: string;
  workspaceId: string;
  productRefs: DefinitionRef[];
  currency: string;
  eligibleCashMinor: number | null;
  refundedEligibleMinor: number | null;
  hasDiscount: boolean | null;
  discountAllowsReferral: boolean | null;
  paidAt: number | null;
  status: "paid" | "refunded" | "disputed";
  completeness: "complete" | "review";
  evidenceId: string;
}

/** Bound once by Engagement; a shared workspace has no implicit attribution. */
export interface ReferralPaymentEnrollment {
  enrollmentId: string;
  campaignId: string;
  campaignRevision: number;
  ruleKey: string;
  buyerUserId: string;
  buyerWorkspaceId: string;
  registeredAt: number;
  target: PromotionTarget;
  startsAt: number;
  paymentsUntil: number;
  providerScope: ProviderScope;
  rule: ReferralPaymentRule;
}

export interface ReferralPaymentHistory {
  payments: ReferralPaymentEvidence[];
  complete: boolean;
  /** Supplied only during native scanning after exhaustive local enumeration; neither snapshot proves history complete. */
  continuation?: TrustedPaymentEvidence & { current: TrustedPaymentSnapshot | null };
}

type ReferralPaymentReview = "invalid_rule" | "incomplete_history" | "payment_missing"
  | "ambiguous_payment" | "scope_mismatch" | "unknown_amount" | "unknown_discount"
  | "late_payment_order" | "invalid_amount" | "currency_mismatch" | "refund_regression" | "admission_refused";

export interface ReferralPaymentAward {
  identity: string;
  canonicalPaymentId: string;
  ordinal: number;
  evidenceId: string;
  originalEligibleMinor: number;
  refundedEligibleMinor: number;
  originalQuantity: number;
  retainedQuantity: number;
  revokeQuantity: number;
  terms: PromotionRewardTerms;
  availableAt: number;
}

export type ReferralPaymentDecision =
  | { status: "review"; code: ReferralPaymentReview }
  | { status: "ineligible"; code: "outside_terms" | "product_not_eligible" | "discount_excluded" | "zero_cash" | "payment_limit" }
  | { status: "waiting" | "eligible"; award: ReferralPaymentAward };

/** @aiPurpose Separate scan continuation from an acceptable financial decision. @aiUsage coverage_pending is previewable but is never persisted or used to admit, reverse or hold an award. */
export type ReferralPaymentSelection = ReferralPaymentDecision | { status: "coverage_pending"; identity: string };

/** Immutable award baseline; refund projection grows without changing its reward source. */
export interface ReferralPaymentReceipt {
  identity: string;
  enrollment: ReferralPaymentEnrollment;
  canonicalPaymentId: string;
  decision: ReferralPaymentDecision;
  originalAward: ReferralPaymentAward | null;
  cumulativeRevokeQuantity: number;
  admissionFailure: PromotionFailure | null;
  admissionAttempted: boolean;
  rewardId: string | null;
  reversalStatus: "none" | "pending" | "succeeded" | "review";
  createdAt: number;
  updatedAt: number;
  version: number;
}

interface ReferralPaymentReversal {
  rewardId: string;
  originalQuantity: number;
  cumulativeRevokeQuantity: number;
  evidenceId: string;
  requestKey: string;
}

export interface ReferralPaymentPorts extends Pick<ReferralPaymentRepo, "getReceipt" | "listReceipts" | "saveReceipt" | "findAward"> {
  getHistory(input: { enrollment: ReferralPaymentEnrollment; canonicalPaymentId: string }): Promise<ReferralPaymentHistory>;
  getEnrollment(input: { enrollmentId: string }): Promise<ReferralPaymentEnrollment | null>;
  admitAward(input: { enrollment: ReferralPaymentEnrollment; award: ReferralPaymentAward; receiptVersion: number }): Promise<{ ok: true; rewardId: string } | { ok: false; failure: PromotionFailure }>;
  reverseAward(input: ReferralPaymentReversal): Promise<{ status: "succeeded" | "review" }>;
  holdAward(input: { rewardId: string }): Promise<unknown>;
  now(): number;
}

export interface ReferralPaymentsService {
  preview(input: { enrollmentId: string; canonicalPaymentId: string }): Promise<ReferralPaymentSelection>;
  reconcile(input: { enrollmentId: string; canonicalPaymentId: string }): Promise<ReferralPaymentReceipt | null>;
}

/** @aiPurpose Pin the original native payment, enrollment and beneficiary for recovery observation. @aiUsage Trusted callers authorize reads; these identities never grant mutation authority. */
export interface ReferralPaymentRecoveryScope extends ProviderScope {
  buyerUserId: string;
  buyerWorkspaceId: string;
  enrollmentId: string;
  campaignId: string;
  campaignRevision: number;
  ruleKey: string;
  canonicalPaymentId: string;
  referrerUserId: string;
  referrerWorkspaceId: string;
}

/** @aiPurpose Describe current native readiness separately from unknown historical execution. @aiUsage Persisted due and history coverage guide observation; only original financial evidence proves completion. */
export interface ReferralPaymentRecoveryProgress {
  scope: ReferralPaymentRecoveryScope;
  asOf: number;
  action: "ready" | "not_due" | "none" | "unavailable";
  selected: boolean;
  reason: string | null;
  recoverAt: number | null;
  lastAttemptAt: number | null;
  lastOutcome: "unknown";
  history: PaymentHistoryCoverage;
  receipt: { identity: string; version: number; updatedAt: number; decision: ReferralPaymentDecision["status"]; reviewCode: string | null } | null;
  observations: { eventId: string; observedAt: number }[];
  reward: { rewardId: string; status: string; startsAt: number; nextAttemptAt: number } | null;
}

/** @aiPurpose Retain actual bounded reconciliation results, including simultaneous progress and review. @aiUsage A confirmed receipt write or complete history is not proof of Billing delivery. */
export interface ReferralPaymentReconciliationResult {
  examined: number;
  waiting: number;
  eligible: number;
  review: number;
  ineligible: number;
  receiptAdvanced: boolean;
  history: PaymentHistoryProgress | null;
}

/** @aiPurpose Report only buyers selected by this real bounded invocation. @aiUsage Missing entries and lost responses remain unknown; no attempt result is fabricated from HTTP or durable version reads. */
export interface ReferralPaymentRecoveryResult {
  buyers: number;
  examined: number;
  failed: number;
  results: ({ buyerUserId: string; selected: true } & (
    | { execution: "settled"; reconciliation: ReferralPaymentReconciliationResult }
    | { execution: "failed"; code: "reconciliation_failed"; advancement: "unknown" }
  ))[];
}

/** @aiPurpose Trusted bounded reconciliation of original enrollment and payment identities. */
export interface ReferralPaymentRecovery {
  reconcile(input: { buyerId: string; now?: number; syncHistory?: boolean }): Promise<ReferralPaymentReconciliationResult>;
  recover(input?: { now?: number; limit?: number }): Promise<ReferralPaymentRecoveryResult>;
  readProgress(input: { scope: ReferralPaymentRecoveryScope; now?: number }): Promise<ReferralPaymentRecoveryProgress>;
}
