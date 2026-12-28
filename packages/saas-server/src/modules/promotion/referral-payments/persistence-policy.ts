/** @aiPurpose Keep receipt recovery timing and original-source closure decisions in Promotion. */
import { planRewardOccurrences, type RewardOccurrence } from "../rewards/planning";
import type { ReferralPaymentReceipt } from "./contracts";

/** @aiPurpose Share the stable original Claim request identity across admission and source closure. */
export const REFERRAL_PAYMENT_REQUEST_PREFIX = "referral-payment:";

export const REFERRAL_PAYMENT_RECOVERY_LIMIT = 50;
export const REFERRAL_PAYMENT_RECOVERY_RETRY_MS = 60_000;
export const REFERRAL_PAYMENT_RECEIPT_LIMIT = 1000;

export function nextReferralPaymentRecovery(receipt: ReferralPaymentReceipt): number | null {
  if (receipt.decision.status === "waiting") {
    return receipt.decision.award.availableAt;
  }
  if (receipt.decision.status === "review" || (receipt.decision.status === "eligible"
    && ((!receipt.rewardId && receipt.admissionAttempted) || receipt.reversalStatus === "pending"))) {
    return receipt.updatedAt + REFERRAL_PAYMENT_RECOVERY_RETRY_MS;
  }
  return null;
}

/** A full refund cancels the original source; uncertainty and partial refunds hold it. */
export function selectReferralPaymentClosure(receipt: ReferralPaymentReceipt): ReferralPaymentClosure | null {
  const phase = receipt.decision.status === "review" ? "hold"
    : (receipt.decision.status === "waiting" || receipt.decision.status === "eligible") && receipt.decision.award.revokeQuantity > 0
      ? receipt.decision.award.revokeQuantity === receipt.decision.award.originalQuantity ? "revoke" : "hold" : null;
  if (!phase) {
    return null;
  }
  const original = receipt.originalAward;
  const planned = original ? planRewardOccurrences({ claimId: receipt.identity, reward: original.terms,
    anchor: original.availableAt - original.terms.delaySeconds * 1000 })[0] : null;
  return { phase, planned, review: receipt.decision.status === "review",
    originalMatches: Boolean(planned && !receipt.enrollment.target.resource && original?.originalQuantity === planned.quantity
      && original.identity === receipt.identity && original.canonicalPaymentId === receipt.canonicalPaymentId) };
}

interface ReferralPaymentClosure {
  phase: "hold" | "revoke"; planned: RewardOccurrence | null; review: boolean; originalMatches: boolean;
}
