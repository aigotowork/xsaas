/** @aiPurpose Deterministic monetary projections and reversal selection across duplicate and delayed events. */
import type { TrustedPaymentSnapshot } from "./contracts";
import type { PaymentFact } from "../contracts";
import { canonical } from "../../ledger/values";

const FIXED_MONETARY_FIELDS = ["grossMinor", "discountMinor", "taxMinor", "creditMinor", "cashPaidMinor", "totalMinor"] as const;

/** @aiPurpose Select durable coverage reversal. @aiUsage Confirmed full reversals supersede partial review receipts. */
export function selectPaymentReversal({ facts }: { facts: readonly PaymentFact[] }): PaymentFact | undefined {
  return facts.filter((fact) => fact.status === "refunded" || fact.status === "disputed")
    .sort((first, second) => reversalPriority(second) - reversalPriority(first)
      || (second.reversal?.amountMinor ?? 0) - (first.reversal?.amountMinor ?? 0)
      || second.occurredAt - first.occurredAt || first.eventId.localeCompare(second.eventId))[0];
}

function reversalPriority(fact: PaymentFact): number {
  return (fact.reversal && !fact.reversal.requiresReview ? 4 : 0) + (fact.status === "disputed" ? 2 : 1);
}

/** @aiPurpose Preserve refund/dispute evidence across delayed receipts. @aiUsage Mark a truncated source complete=false. */
export function mergePaymentSnapshots({ snapshots, complete }: { snapshots: readonly TrustedPaymentSnapshot[]; complete: boolean }): TrustedPaymentSnapshot | null {
  if (snapshots.length === 0) {
    return null;
  }
  const ordered = [...snapshots].sort((first, second) => second.observedAt - first.observedAt || second.eventCreatedAt - first.eventCreatedAt);
  const settled = ordered.filter(isSettledPaymentSnapshot);
  const newest = settled[0] ?? ordered.find((snapshot) => snapshot.state === "failed") ?? ordered[0];
  const refunds = [...new Map([...ordered].reverse().flatMap((snapshot) => snapshot.refunds).map((refund) => [refund.refundId, refund])).values()];
  const knownRefunds = ordered.flatMap((snapshot) => snapshot.refundedMinor === null ? [] : [snapshot.refundedMinor]);
  const refundedMinor = knownRefunds.length > 0 ? Math.max(...knownRefunds) : null;
  const disputed = ordered.some((snapshot) => snapshot.disputed);
  const reasons = [...newest.reviewReasons];
  if (!complete) {
    reasons.push("snapshot_history_incomplete");
  }
  if (ordered.some((snapshot) => snapshot.paymentId !== newest.paymentId || snapshot.accountId !== newest.accountId || snapshot.mode !== newest.mode)) {
    reasons.push("payment_identity_conflict");
  }
  if (settled.some((snapshot) => settledSnapshotConflict({ first: snapshot, second: newest }))) {
    reasons.push("settled_snapshot_conflict");
  }
  if (refundedMinor !== null && refundedMinor > (newest.refundedMinor ?? 0)) {
    reasons.push("refund_snapshot_out_of_order");
  }
  if (disputed) {
    reasons.push("payment_disputed");
  }
  const reviewReasons = [...new Set(reasons)];
  const paidTimes = settled.flatMap((snapshot) => snapshot.paidAt === null ? [] : [snapshot.paidAt]);
  return { ...newest, refunds, refundedMinor, disputed, paidAt: paidTimes.length > 0 ? Math.min(...paidTimes) : newest.paidAt,
    disputeIds: [...new Set(ordered.flatMap((snapshot) => snapshot.disputeIds))],
    completeness: reviewReasons.length === 0 ? "complete" : "review", reviewReasons,
    eligibleCashMinor: reviewReasons.length === 0 ? newest.eligibleCashMinor : null,
    eligibleRefundedMinor: reviewReasons.length === 0 ? newest.eligibleRefundedMinor : null };
}

/** @aiPurpose Reuse the native settled-first population for merging and original-evidence continuity. @aiUsage Nonpaid attempts never replace a settled monetary observation. */
export function isSettledPaymentSnapshot(snapshot: TrustedPaymentSnapshot): boolean {
  return snapshot.state === "paid" || snapshot.state === "free";
}

function settledSnapshotConflict({ first, second }: { first: TrustedPaymentSnapshot; second: TrustedPaymentSnapshot }): boolean {
  if ((first.currency !== null && second.currency !== null && first.currency !== second.currency)
    || first.buyerId !== second.buyerId || canonical(first.target) !== canonical(second.target)
    || (first.discountAllowsReferral !== undefined && first.discountAllowsReferral !== null && second.discountAllowsReferral !== undefined
      && second.discountAllowsReferral !== null && first.discountAllowsReferral !== second.discountAllowsReferral)
    || FIXED_MONETARY_FIELDS.some((field) => first[field] !== null && second[field] !== null && first[field] !== second[field])) {
    return true;
  }
  const firstDiscounts = fixedDiscounts(first);
  const secondDiscounts = fixedDiscounts(second);
  if (firstDiscounts === null || secondDiscounts === null) {
    return false;
  }
  if (firstDiscounts !== secondDiscounts) {
    return true;
  }
  return first.discounts.every((discount) => discount.discountId !== null) && second.discounts.every((discount) => discount.discountId !== null)
    && canonical(first.discounts.map((discount) => discount.discountId).sort()) !== canonical(second.discounts.map((discount) => discount.discountId).sort());
}

function fixedDiscounts(snapshot: TrustedPaymentSnapshot): string | null {
  if (snapshot.discountMinor === null || (snapshot.discountMinor > 0 && snapshot.discounts.length === 0)
    || snapshot.discounts.some((discount) => discount.couponId === null || discount.amountMinor === null)) {
    return null;
  }
  return canonical(snapshot.discounts.map((discount) => canonical([discount.couponId, discount.promotionCodeId, discount.amountMinor])).sort());
}
