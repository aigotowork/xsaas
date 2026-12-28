/** @aiPurpose Exact integer rebate selection with stable first-payment order and cumulative refunds. */
import type { DefinitionRef } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { boundedBigInt } from "@xsaas/saas-server/modules/billing/catalog/pricing.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { sameRef } from "@xsaas/saas-server/modules/billing/commerce/bindings.ts";
import { isSettledPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/summary.ts";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import type { PromotionRewardTerms } from "../contracts";
import type { ReferralPaymentAward, ReferralPaymentDecision, ReferralPaymentEnrollment, ReferralPaymentEvidence, ReferralPaymentHistory, ReferralPaymentReceipt, ReferralPaymentRule, ReferralPaymentSelection } from "./contracts";

const MAX_FIRST_PAYMENTS = 100;
const MAX_WAIT_SECONDS = 366 * 24 * 60 * 60;
/** @aiPurpose Bound campaign product selection in policy and request schemas. @aiUsage Publication imports this ceiling rather than duplicating it. */
export const MAX_REFERRAL_PAYMENT_PRODUCTS = 100;

/** @aiPurpose Reuse the exact receipt identity in admission, recovery and reversal. @aiUsage Revision changes never reopen payment eligibility. */
export function referralPaymentIdentity({ enrollment, canonicalPaymentId }: {
  enrollment: ReferralPaymentEnrollment; canonicalPaymentId: string;
}): string {
  return canonical([enrollment.campaignId, enrollment.ruleKey, canonicalPaymentId, enrollment.target]);
}

/** @aiPurpose Preview and reconcile share first-N, waiting and refund decisions. @aiUsage History and enrollment must be loaded by trusted adapters. */
export function selectReferralPayment({ enrollment, canonicalPaymentId, history, previous = [], now }: {
  enrollment: ReferralPaymentEnrollment;
  canonicalPaymentId: string;
  history: ReferralPaymentHistory;
  previous?: readonly ReferralPaymentReceipt[];
  now: number;
}): ReferralPaymentSelection {
  if (!validateReferralPaymentRule(enrollment.rule) || !Number.isSafeInteger(now) || !Number.isSafeInteger(enrollment.startsAt)
    || !Number.isSafeInteger(enrollment.paymentsUntil) || enrollment.startsAt >= enrollment.paymentsUntil) {
    return { status: "review", code: "invalid_rule" };
  }
  if (!history.complete) {
    return incompleteHistoryDecision({ enrollment, canonicalPaymentId, history, previous });
  }
  const selected = eligiblePaymentHistory({ enrollment, canonicalPaymentId, history });
  if (!selected.ok) {
    return selected.decision;
  }
  const { payment, ordered } = selected;
  const ordinal = ordered.findIndex((item) => item.canonicalPaymentId === canonicalPaymentId) + 1;
  if (ordinal === 0) {
    return { status: "ineligible", code: "zero_cash" };
  }
  // A newly discovered earlier payment changes a committed first-N decision; never silently move its slot.
  if (hasChangedPaymentOrder({ previous, ordered })) {
    return { status: "review", code: "late_payment_order" };
  }
  if (ordinal > enrollment.rule.firstPayments) {
    return { status: "ineligible", code: "payment_limit" };
  }
  return paymentAwardDecision({ enrollment, canonicalPaymentId, payment, ordinal, now });
}

function incompleteHistoryDecision({ enrollment, canonicalPaymentId, history, previous }: {
  enrollment: ReferralPaymentEnrollment; canonicalPaymentId: string; history: ReferralPaymentHistory;
  previous: readonly ReferralPaymentReceipt[];
}): ReferralPaymentSelection {
  const existing = previous.find((receipt) => receipt.identity === referralPaymentIdentity({ enrollment, canonicalPaymentId }));
  if (history.continuation && existing?.originalAward && existing.rewardId && existing.admissionAttempted
    && (existing.decision.status === "waiting" || existing.decision.status === "eligible")) {
    const known = eligiblePaymentHistory({ enrollment, canonicalPaymentId, history });
    if (!known.ok) {
      return known.decision;
    }
    if (hasChangedPaymentOrder({ previous, ordered: known.ordered })) {
      return { status: "review", code: "late_payment_order" };
    }
    if (sameCommittedPayment({ enrollment, receipt: existing, payment: known.payment, continuation: history.continuation })) {
      return { status: "coverage_pending", identity: existing.identity };
    }
  }
  return { status: "review", code: "incomplete_history" };
}

function paymentAwardDecision({ enrollment, canonicalPaymentId, payment, ordinal, now }: {
  enrollment: ReferralPaymentEnrollment; canonicalPaymentId: string; payment: ReferralPaymentEvidence;
  ordinal: number; now: number;
}): ReferralPaymentSelection {
  const cash = payment.eligibleCashMinor!;
  const refunded = payment.refundedEligibleMinor!;
  const terms = rewardTerms({ rule: enrollment.rule, amountMinor: cash });
  const remainingCash = payment.status === "disputed" ? 0 : cash - refunded;
  const retainedQuantity = enrollment.rule.reward.kind === "amount_ratio"
    ? rewardTerms({ rule: enrollment.rule, amountMinor: remainingCash }).quantity
    : Number(BigInt(terms.quantity) * BigInt(remainingCash) / BigInt(cash));
  const availableAt = payment.paidAt! + terms.delaySeconds * 1000;
  if (!Number.isSafeInteger(availableAt) || !Number.isFinite(new Date(availableAt).getTime())) {
    return { status: "review", code: "invalid_amount" };
  }
  const award: ReferralPaymentAward = {
    identity: referralPaymentIdentity({ enrollment, canonicalPaymentId }), canonicalPaymentId, ordinal,
    evidenceId: payment.evidenceId, originalEligibleMinor: cash, refundedEligibleMinor: refunded,
    originalQuantity: terms.quantity, retainedQuantity, revokeQuantity: terms.quantity - retainedQuantity,
    terms, availableAt,
  };
  return { status: now < availableAt ? "waiting" : "eligible", award };
}

/** @aiPurpose Project merged native money without substituting price or scan freshness for cash evidence. @aiUsage Runtime and continuity proof share this exact projection. */
export function toReferralEvidence(payment: TrustedPaymentSnapshot): ReferralPaymentEvidence {
  return { provider: payment.provider, accountId: payment.accountId, mode: payment.mode,
    canonicalPaymentId: payment.paymentId, buyerUserId: payment.buyerId ?? "", workspaceId: payment.target.workspaceId,
    productRefs: payment.productRefs, currency: payment.currency?.toLowerCase() ?? "", eligibleCashMinor: payment.eligibleCashMinor,
    refundedEligibleMinor: payment.eligibleRefundedMinor, hasDiscount: payment.discountMinor === null ? null : payment.discountMinor > 0 || payment.discounts.length > 0,
    discountAllowsReferral: payment.discountAllowsReferral ?? null,
    paidAt: payment.paidAt, status: payment.disputed ? "disputed" : (payment.refundedMinor ?? 0) > 0 ? "refunded" : "paid",
    completeness: payment.completeness, evidenceId: canonical([payment.paymentId, payment.eventId]),
  };
}

function hasChangedPaymentOrder({ previous, ordered }: {
  previous: readonly ReferralPaymentReceipt[]; ordered: readonly ReferralPaymentEvidence[];
}): boolean {
  return previous.some((receipt) => {
    const baseline = receipt.originalAward;
    if (!baseline) {
      return false;
    }
    const next = ordered.findIndex((item) => item.canonicalPaymentId === receipt.canonicalPaymentId) + 1;
    return next === 0 || next !== baseline.ordinal;
  });
}

function sameCommittedPayment({ enrollment, receipt, payment, continuation }: {
  enrollment: ReferralPaymentEnrollment; receipt: ReferralPaymentReceipt; payment: ReferralPaymentEvidence;
  continuation: NonNullable<ReferralPaymentHistory["continuation"]>;
}): boolean {
  const { original, current, observations } = continuation;
  const award = receipt.originalAward;
  if (!continuation.complete || !original || !current || !award || original.state !== "paid" || original.completeness !== "complete"
    || canonical(receipt.enrollment) !== canonical(enrollment) || original.paymentId !== receipt.canonicalPaymentId
    || canonical([original.paymentId, original.eventId]) !== award.evidenceId
    || original.eligibleCashMinor !== award.originalEligibleMinor || original.eligibleRefundedMinor !== award.refundedEligibleMinor
    || original.paidAt !== award.availableAt - award.terms.delaySeconds * 1000
    || canonical(toReferralEvidence(current)) !== canonical(payment)) {
    return false;
  }
  // Compare every retained source, ownership, line, discount, cash and reversal field; only observation metadata may advance.
  const baseline = paymentContinuityValue(original);
  return baseline === paymentContinuityValue(current) && observations.some((item) => item.eventId === original.eventId)
    && observations.every((item) => !isSettledPaymentSnapshot(item) || baseline === paymentContinuityValue(item));
}

function paymentContinuityValue(payment: TrustedPaymentSnapshot): string {
  return canonical({ ...payment, eventId: "", eventCreatedAt: 0, observedAt: 0 });
}

function eligiblePaymentHistory({ enrollment, canonicalPaymentId, history }: {
  enrollment: ReferralPaymentEnrollment; canonicalPaymentId: string; history: ReferralPaymentHistory;
}): { ok: true; payment: ReferralPaymentEvidence; ordered: ReferralPaymentEvidence[] } | { ok: false; decision: ReferralPaymentDecision } {
  const unique = new Map<string, ReferralPaymentEvidence>();
  for (const payment of history.payments) {
    const duplicate = unique.get(payment.canonicalPaymentId);
    if (duplicate && canonical(duplicate) !== canonical(payment)) {
      return { ok: false, decision: { status: "review", code: "ambiguous_payment" } };
    }
    unique.set(payment.canonicalPaymentId, payment);
  }
  const payment = unique.get(canonicalPaymentId);
  if (!payment) {
    return { ok: false, decision: { status: "review", code: "payment_missing" } };
  }
  const ordered: ReferralPaymentEvidence[] = [];
  for (const item of unique.values()) {
    const decision = historyPaymentDecision({ enrollment, payment: item, canonicalPaymentId });
    if (decision === "exclude") {
      continue;
    }
    if (decision) {
      return { ok: false, decision };
    }
    if (item.eligibleCashMinor! > 0) {
      ordered.push(item);
    }
  }
  ordered.sort((left, right) => left.paidAt! - right.paidAt! || left.canonicalPaymentId.localeCompare(right.canonicalPaymentId));
  return { ok: true, payment, ordered };
}

function historyPaymentDecision({ enrollment, payment, canonicalPaymentId }: {
  enrollment: ReferralPaymentEnrollment; payment: ReferralPaymentEvidence; canonicalPaymentId: string;
}): ReferralPaymentDecision | "exclude" | undefined {
  if (!matchesEnrollment({ enrollment, payment })) {
    return { status: "review", code: "scope_mismatch" };
  }
  if (payment.paidAt === null || !Number.isSafeInteger(payment.paidAt)) {
    return { status: "review", code: "invalid_amount" };
  }
  const exclusion = paymentExclusion({ enrollment, payment });
  if (exclusion) {
    return payment.canonicalPaymentId === canonicalPaymentId ? exclusion : "exclude";
  }
  return historyPaymentAmountFailure(payment);
}

function historyPaymentAmountFailure(payment: ReferralPaymentEvidence): ReferralPaymentDecision | undefined {
  if (payment.completeness !== "complete" || payment.eligibleCashMinor === null || payment.refundedEligibleMinor === null) {
    return { status: "review", code: "unknown_amount" };
  }
  if (!validAmount(payment.eligibleCashMinor) || !validAmount(payment.refundedEligibleMinor)
    || payment.refundedEligibleMinor > payment.eligibleCashMinor) {
    return { status: "review", code: "invalid_amount" };
  }
  if (payment.hasDiscount === null || (payment.hasDiscount && payment.discountAllowsReferral === null)) {
    return { status: "review", code: "unknown_discount" };
  }
  return undefined;
}

/** @aiPurpose Core bounds trusted variable awards against enrolled terms. @aiUsage This validates terms, while Commerce proves source amounts and chronology. */
export function validateReferralPaymentReward({ rule, reward }: { rule: ReferralPaymentRule; reward: PromotionRewardTerms }): boolean {
  if (!validateReferralPaymentRule(rule) || !validAmount(reward.quantity) || !validAmount(reward.budgetUnits)) {
    return false;
  }
  if (rule.reward.kind === "fixed_package") {
    return canonical(reward) === canonical({ ...rule.reward.terms, delaySeconds: rule.waitingSeconds + rule.reward.terms.delaySeconds });
  }
  return sameRef({ first: rule.reward.packageRef, second: reward.packageRef })
    && reward.quantity <= rule.reward.maximumQuantity
    && BigInt(reward.budgetUnits) === BigInt(reward.quantity) * BigInt(rule.reward.budgetUnitsPerQuantity)
    && reward.delaySeconds === rule.waitingSeconds && reward.validitySeconds === rule.reward.validitySeconds;
}

/** @aiPurpose Validate the largest possible catalog award when publishing a rule. @aiUsage Use after validateReferralPaymentRule; money evidence still comes from Commerce. */
export function maximumReferralPaymentReward(rule: ReferralPaymentRule): PromotionRewardTerms {
  if (!validateReferralPaymentRule(rule)) {
    throw new Error("promotion_invalid_referral_payment_rule");
  }
  return rule.reward.kind === "fixed_package" ? rewardTerms({ rule, amountMinor: 0 })
    : ratioTerms({ reward: rule.reward, quantity: rule.reward.maximumQuantity, waitingSeconds: rule.waitingSeconds });
}

/** @aiPurpose Reject unsupported or unbounded rebate terms at publication. @aiUsage Core and Commerce use this same rule validator. */
export function validateReferralPaymentRule(rule: ReferralPaymentRule): boolean {
  if (!Number.isSafeInteger(rule.firstPayments) || rule.firstPayments < 1 || rule.firstPayments > MAX_FIRST_PAYMENTS
    || !Number.isSafeInteger(rule.paymentWindowSeconds) || rule.paymentWindowSeconds < 1 || rule.paymentWindowSeconds > MAX_WAIT_SECONDS
    || !Number.isSafeInteger(rule.waitingSeconds) || rule.waitingSeconds < 0 || rule.waitingSeconds > MAX_WAIT_SECONDS
    || !Array.isArray(rule.productRefs) || rule.productRefs.length === 0 || rule.productRefs.length > MAX_REFERRAL_PAYMENT_PRODUCTS
    || !rule.productRefs.every(validRef) || typeof rule.combinesWithDiscount !== "boolean") {
    return false;
  }
  return validReferralReward({ reward: rule.reward, waitingSeconds: rule.waitingSeconds });
}

function validReferralReward({ reward, waitingSeconds }: { reward: ReferralPaymentRule["reward"]; waitingSeconds: number }): boolean {
  if (reward.kind === "fixed_package") {
    return validRef(reward.terms.packageRef) && validAmount(reward.terms.quantity) && reward.terms.quantity > 0
      && validAmount(reward.terms.budgetUnits) && validAmount(reward.terms.delaySeconds)
      && waitingSeconds + reward.terms.delaySeconds <= MAX_WAIT_SECONDS
      && validValidity(reward.terms.validitySeconds);
  }
  return reward.kind === "amount_ratio" && validRef(reward.packageRef) && /^[a-z]{3}$/.test(reward.currency)
    && validAmount(reward.quantityNumerator) && reward.quantityNumerator > 0
    && validAmount(reward.minorDenominator) && reward.minorDenominator > 0
    && validAmount(reward.maximumQuantity) && reward.maximumQuantity > 0
    && validAmount(reward.budgetUnitsPerQuantity)
    && BigInt(reward.maximumQuantity) * BigInt(reward.budgetUnitsPerQuantity) <= BigInt(Number.MAX_SAFE_INTEGER)
    && validValidity(reward.validitySeconds);
}

function validValidity(seconds: number | undefined): boolean {
  return seconds === undefined || (validAmount(seconds) && seconds > 0 && seconds <= MAX_WAIT_SECONDS);
}

function validAmount(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function validRef(ref: DefinitionRef): boolean {
  return Boolean(ref.id) && Number.isSafeInteger(ref.revision) && ref.revision >= 1;
}

function matchesEnrollment({ enrollment, payment }: { enrollment: ReferralPaymentEnrollment; payment: ReferralPaymentEvidence }): boolean {
  return payment.buyerUserId === enrollment.buyerUserId && payment.workspaceId === enrollment.buyerWorkspaceId
    && payment.provider === enrollment.providerScope.provider && payment.accountId === enrollment.providerScope.accountId
    && payment.mode === enrollment.providerScope.mode;
}

function paymentExclusion({ enrollment, payment }: { enrollment: ReferralPaymentEnrollment; payment: ReferralPaymentEvidence }): ReferralPaymentDecision | null {
  if (payment.paidAt === null) {
    return { status: "review", code: "unknown_amount" };
  }
  if (payment.paidAt < enrollment.startsAt || payment.paidAt >= enrollment.paymentsUntil) {
    return { status: "ineligible", code: "outside_terms" };
  }
  if (payment.productRefs.length === 0) {
    return { status: "review", code: "unknown_amount" };
  }
  if (!payment.productRefs.some((product) => enrollment.rule.productRefs.some((eligible) => sameRef({ first: product, second: eligible })))) {
    return { status: "ineligible", code: "product_not_eligible" };
  }
  if (!payment.productRefs.every((product) => enrollment.rule.productRefs.some((eligible) => sameRef({ first: product, second: eligible })))) {
    return { status: "review", code: "unknown_amount" };
  }
  if (enrollment.rule.reward.kind === "amount_ratio" && payment.currency !== enrollment.rule.reward.currency) {
    return { status: "review", code: "currency_mismatch" };
  }
  if (!enrollment.rule.combinesWithDiscount && payment.hasDiscount === true) {
    return { status: "ineligible", code: "discount_excluded" };
  }
  if (payment.hasDiscount && payment.discountAllowsReferral === false) {
    return { status: "ineligible", code: "discount_excluded" };
  }
  return null;
}

function rewardTerms({ rule, amountMinor }: { rule: ReferralPaymentRule; amountMinor: number }): PromotionRewardTerms {
  if (rule.reward.kind === "fixed_package") {
    return { ...rule.reward.terms, delaySeconds: rule.waitingSeconds + rule.reward.terms.delaySeconds };
  }
  const rawQuantity = BigInt(amountMinor) * BigInt(rule.reward.quantityNumerator) / BigInt(rule.reward.minorDenominator);
  const quantity = boundedBigInt({ amount: rawQuantity < BigInt(rule.reward.maximumQuantity) ? rawQuantity : BigInt(rule.reward.maximumQuantity), maximum: rule.reward.maximumQuantity });
  return ratioTerms({ reward: rule.reward, quantity, waitingSeconds: rule.waitingSeconds });
}

function ratioTerms({ reward, quantity, waitingSeconds }: {
  reward: Extract<ReferralPaymentRule["reward"], { kind: "amount_ratio" }>; quantity: number; waitingSeconds: number;
}): PromotionRewardTerms {
  return { packageRef: reward.packageRef, quantity,
    budgetUnits: boundedBigInt({ amount: BigInt(quantity) * BigInt(reward.budgetUnitsPerQuantity), maximum: Number.MAX_SAFE_INTEGER }),
    delaySeconds: waitingSeconds, ...(reward.validitySeconds === undefined ? {} : { validitySeconds: reward.validitySeconds }) };
}
