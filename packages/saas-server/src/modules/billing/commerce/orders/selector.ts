/** @aiPurpose Project authorized purchase monetary evidence without inferred allocations or historical prices. */
import { targetKey } from "../../ledger/values";
import type { Purchase } from "../contracts";
import type { ActualDiscount, TrustedPaymentSnapshot } from "../facts/contracts";
import { mergePaymentSnapshots } from "../facts/summary";
import type { PurchaseOrderExpected, PurchaseOrderFacts, PurchaseOrderPayment } from "./contracts";

/** @aiPurpose Derive expected versus actual facts at economic-payment grain. @aiUsage Supply snapshots from one bounded read; complete=false prevents claims of complete evidence. */
export function selectPurchaseOrderFacts({ purchase, snapshots, complete }: {
  purchase: Purchase; snapshots: readonly TrustedPaymentSnapshot[]; complete: boolean;
}): PurchaseOrderFacts {
  const expected = selectExpected(purchase);
  let review = !complete || (purchase.discountSnapshot !== null && purchase.discountSnapshot !== undefined && expected === null);
  const grouped = groupPurchaseSnapshots({ purchase, snapshots });
  review ||= grouped.review;
  const payments: PurchaseOrderPayment[] = [];
  for (const group of grouped.groups.values()) {
    const snapshot = mergePaymentSnapshots({ snapshots: group, complete });
    if (!snapshot) {
      continue;
    }
    const payment = projectPayment({ purchase, snapshot, expected });
    if (payment.completeness === "review" || payment.comparison === "mismatch") {
      review = true;
    }
    payments.push(payment);
  }
  payments.sort((first, second) => (second.paidAt ?? 0) - (first.paidAt ?? 0) || first.paymentId.localeCompare(second.paymentId));
  return { purchaseId: purchase.id, expected, payments, completeness: review ? "review" : payments.length === 0 ? "unrecorded" : "complete" };
}

function selectExpected(purchase: Purchase): PurchaseOrderExpected | null {
  const snapshot = purchase.discountSnapshot;
  if (!snapshot || snapshot.provider !== purchase.binding.provider || snapshot.accountId !== purchase.binding.accountId
    || snapshot.mode !== purchase.binding.mode || snapshot.productRef.id !== purchase.productRef.id || snapshot.productRef.revision !== purchase.productRef.revision
    || snapshot.productId !== purchase.binding.productId || snapshot.priceId !== purchase.binding.priceId || snapshot.quantity !== purchase.quantity
    || currency(snapshot.currency) !== currency(purchase.binding.verifiedPrice.currency) || currency(snapshot.currency) === null
    || minor(snapshot.baseAmountMinor) === null || minor(snapshot.expectedDiscountMinor) === null || minor(snapshot.expectedTotalMinor) === null
    || snapshot.baseAmountMinor - snapshot.expectedDiscountMinor !== snapshot.expectedTotalMinor) {
    return null;
  }
  return { currency: snapshot.currency.toUpperCase(), grossMinor: snapshot.baseAmountMinor, discountMinor: snapshot.expectedDiscountMinor,
    totalBeforeTaxMinor: snapshot.expectedTotalMinor, couponId: snapshot.couponId, promotionCodeId: snapshot.promotionCodeId };
}

function belongsToPurchase({ purchase, snapshot }: { purchase: Purchase; snapshot: TrustedPaymentSnapshot }): boolean {
  return snapshot.source === "native_checkout" && snapshot.provider === purchase.binding.provider && snapshot.accountId === purchase.binding.accountId
    && snapshot.mode === purchase.binding.mode && targetKey(snapshot.target) === targetKey(purchase.target);
}

function projectPayment({ purchase, snapshot, expected }: { purchase: Purchase; snapshot: TrustedPaymentSnapshot; expected: PurchaseOrderExpected | null }): PurchaseOrderPayment {
  const attributable = paymentAttributable({ purchase, snapshot });
  const amounts = projectAmounts({ snapshot, attributable });
  const paymentCurrency = currency(snapshot.currency);
  const complete = snapshot.completeness === "complete" && attributable && paymentCurrency !== null && Object.values(amounts).every((amount) => amount !== null);
  const discounts = attributable ? snapshot.discounts.map(projectDiscount) : [];
  const discountState = amounts.discountMinor === null ? "unrecorded" : !complete ? "review" : amounts.discountMinor === 0 ? "none" : "applied";
  const comparison = compareInitialPayment({ purchase, snapshot, expected, complete, discounts });
  return { paymentId: snapshot.paymentId, state: snapshot.state, paidAt: snapshot.paidAt,
    currency: paymentCurrency, ...amounts, disputed: snapshot.disputed, discountState, comparison,
    completeness: complete ? "complete" : "review", discounts };
}

function compareInitialPayment({ purchase, snapshot, expected, complete, discounts }: {
  purchase: Purchase; snapshot: TrustedPaymentSnapshot; expected: PurchaseOrderExpected | null; complete: boolean; discounts: readonly ActualDiscount[];
}): PurchaseOrderPayment["comparison"] {
  if (!expected) {
    return "unrecorded";
  }
  if (!complete || !purchase.checkoutSessionId || snapshot.checkoutSessionId !== purchase.checkoutSessionId
    || (snapshot.state !== "paid" && snapshot.state !== "free")) {
    return "not_comparable";
  }
  if (expected.currency !== currency(snapshot.currency) || expected.grossMinor !== snapshot.grossMinor || expected.discountMinor !== snapshot.discountMinor) {
    return "mismatch";
  }
  if (discounts.length === 0) {
    return expected.discountMinor === 0 ? "not_comparable" : "mismatch";
  }
  return discounts.every((discount) => discount.couponId === expected.couponId && discount.promotionCodeId === expected.promotionCodeId) ? "match" : "mismatch";
}

function projectDiscount(discount: ActualDiscount): ActualDiscount {
  return { discountId: discount.discountId, couponId: discount.couponId, promotionCodeId: discount.promotionCodeId, amountMinor: minor(discount.amountMinor) };
}

function minor(value: number | null): number | null {
  return value !== null && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function currency(value: string | null): string | null {
  return value !== null && /^[a-zA-Z]{3}$/.test(value) ? value.toUpperCase() : null;
}

function groupPurchaseSnapshots({ purchase, snapshots }: {
  purchase: Purchase; snapshots: readonly TrustedPaymentSnapshot[];
}) {
  let review = false;
  const groups = new Map<string, TrustedPaymentSnapshot[]>();
  for (const snapshot of snapshots) {
    if (snapshot.purchaseId !== purchase.id) {
      continue;
    }
    if (!belongsToPurchase({ purchase, snapshot })) {
      review = true;
      continue;
    }
    const group = groups.get(snapshot.paymentId) ?? [];
    group.push(snapshot);
    groups.set(snapshot.paymentId, group);
  }
  return { groups, review };
}

function paymentAttributable({ purchase, snapshot }: { purchase: Purchase; snapshot: TrustedPaymentSnapshot }): boolean {
  const line = snapshot.lines[0];
  return snapshot.lines.length === 1 && line?.productId === purchase.binding.productId && line.priceId === purchase.binding.priceId
    && line.quantity === purchase.quantity && snapshot.productRefs.length === 1
    && snapshot.productRefs[0].id === purchase.productRef.id && snapshot.productRefs[0].revision === purchase.productRef.revision;
}

function projectAmounts({ snapshot, attributable }: { snapshot: TrustedPaymentSnapshot; attributable: boolean }) {
  return {
    grossMinor: attributable ? minor(snapshot.grossMinor) : null,
    discountMinor: attributable ? minor(snapshot.discountMinor) : null,
    taxMinor: attributable ? minor(snapshot.taxMinor) : null,
    totalMinor: attributable ? minor(snapshot.totalMinor) : null,
    creditMinor: attributable ? minor(snapshot.creditMinor) : null,
    cashPaidMinor: attributable ? minor(snapshot.cashPaidMinor) : null,
    refundedMinor: attributable ? minor(snapshot.refundedMinor) : null,
  };
}
