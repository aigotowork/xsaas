/** @aiPurpose Project confirmed transaction amounts and complete item allocations without inferring revenue. */
import { ANALYTICS_LIMITS, type AnalyticsCommerceLine, type AnalyticsEvent, type AnalyticsItem, type AnalyticsPolicy, type AnalyticsTransaction } from "../contracts";
import { createAnalyticsEvent, isAnalyticsTransactionId, isValidAnalyticsPolicy } from "./events";

/** Canonical identity is chosen by commerce, not by whichever webhook happened to arrive first. */
export function analyticsTransactionId(transaction: AnalyticsTransaction): string | null {
  const value = `${transaction.namespace}:${transaction.kind}:${transaction.id}`;
  return isAnalyticsTransactionId(value) ? value : null;
}

export function mapAnalyticsPurchase({ transaction, status, paidAmountMinor, currency, lines, complete, amountsReconciled, taxMinor, coupon, appLocale, policy }: AnalyticsPurchaseInput): AnalyticsEvent<"purchase"> | null {
  if (status !== "paid" || !complete || !isPositiveMinor(paidAmountMinor) || !isValidAnalyticsPolicy(policy)) {
    return null;
  }
  const transactionId = analyticsTransactionId(transaction);
  const projected = projectLines({ lines, currency, policy });
  if (!transactionId || !projected) {
    return null;
  }
  const params: { transaction_id: string; currency: string; items: AnalyticsItem[]; value?: number; tax?: number; coupon?: string; app_locale?: string } = {
    transaction_id: transactionId, currency, items: projected.items,
  };
  // Only reconciled net merchandise is revenue. Grants, list prices and gross invoice totals are not.
  if (amountsReconciled && projected.netMinor !== null && isNonnegativeMinor(taxMinor ?? 0)
    && projected.netMinor + (taxMinor ?? 0) === paidAmountMinor) {
    params.value = projected.netMinor / projected.scale;
    if (taxMinor !== undefined) {
      params.tax = taxMinor / projected.scale;
    }
    if (coupon !== undefined) {
      params.coupon = coupon;
    }
  } else {
    params.items = projected.items.map(({ price: __price, ...item }) => item);
  }
  if (appLocale !== undefined) {
    params.app_locale = appLocale;
  }
  const event = createAnalyticsEvent({ name: "purchase", source: "commerce", params, policy });
  return event?.name === "purchase" ? event : null;
}

export function mapAnalyticsRefund({ transaction, status, refundedAmountMinor, currency, netRefundMinor, lines, complete, appLocale, policy }: AnalyticsRefundInput): AnalyticsEvent<"refund"> | null {
  if (status !== "succeeded" || !isPositiveMinor(refundedAmountMinor) || !isValidAnalyticsPolicy(policy)) {
    return null;
  }
  const transactionId = analyticsTransactionId(transaction);
  const digits = policy.currencyMinorUnits[currency];
  if (!transactionId || digits === undefined) {
    return null;
  }
  const params: { transaction_id: string; currency: string; value?: number; items?: AnalyticsItem[]; app_locale?: string } = { transaction_id: transactionId, currency };
  if (netRefundMinor !== undefined) {
    if (!isNonnegativeMinor(netRefundMinor) || netRefundMinor > refundedAmountMinor) {
      return null;
    }
    params.value = netRefundMinor / (10 ** digits);
  }
  if (lines !== undefined) {
    const items = projectRefundItems({ lines, currency, policy, complete, netRefundMinor, refundedAmountMinor });
    if (!items) {
      return null;
    }
    params.items = items;
  }
  if (appLocale !== undefined) {
    params.app_locale = appLocale;
  }
  const event = createAnalyticsEvent({ name: "refund", source: "commerce", params, policy });
  return event?.name === "refund" ? event : null;
}

function projectRefundItems({ lines, currency, policy, complete, netRefundMinor, refundedAmountMinor }: Pick<AnalyticsRefundInput, "lines" | "currency" | "policy" | "complete" | "netRefundMinor" | "refundedAmountMinor"> & { lines: readonly AnalyticsCommerceLine[] }): AnalyticsItem[] | null {
  const projected = complete ? projectLines({ lines, currency, policy }) : null;
  if (!projected || (netRefundMinor !== undefined && projected.netMinor !== netRefundMinor)
    || (projected.netMinor !== null && projected.netMinor > refundedAmountMinor)) {
    return null;
  }
  return netRefundMinor !== undefined ? projected.items : projected.items.map(({ price: __price, ...item }) => item);
}

function projectLines({ lines, currency, policy }: { lines: readonly AnalyticsCommerceLine[]; currency: string; policy: AnalyticsPolicy }) {
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > ANALYTICS_LIMITS.items || !Object.hasOwn(policy.currencyMinorUnits, currency)) {
    return null;
  }
  const unique = selectUniqueLines({ lines, policy });
  return unique ? projectUniqueLines({ lines: unique, scale: 10 ** policy.currencyMinorUnits[currency], policy }) : null;
}

function selectUniqueLines({ lines, policy }: { lines: readonly AnalyticsCommerceLine[]; policy: AnalyticsPolicy }): AnalyticsCommerceLine[] | null {
  const unique = new Map<string, AnalyticsCommerceLine>();
  for (const line of lines) {
    if (!isValidCommerceLine({ line, policy })) {
      return null;
    }
    const previous = unique.get(line.lineKey);
    if (previous && (previous.itemId !== line.itemId || previous.quantity !== line.quantity || previous.netAmountMinor !== line.netAmountMinor)) {
      return null;
    }
    unique.set(line.lineKey, line);
  }
  return [...unique.values()].sort((a, b) => a.lineKey.localeCompare(b.lineKey));
}

function isValidCommerceLine({ line, policy }: { line: AnalyticsCommerceLine; policy: AnalyticsPolicy }): boolean {
  return !!line && typeof line.lineKey === "string" && line.lineKey.length > 0 && line.lineKey.length <= ANALYTICS_LIMITS.string
    && Number.isSafeInteger(line.quantity) && line.quantity > 0 && line.quantity <= ANALYTICS_LIMITS.quantity
    && policy.items.some((item) => item.item_id === line.itemId)
    && (line.netAmountMinor === undefined || isNonnegativeMinor(line.netAmountMinor));
}

function projectUniqueLines({ lines, scale, policy }: { lines: readonly AnalyticsCommerceLine[]; scale: number; policy: AnalyticsPolicy }) {
  const items: AnalyticsItem[] = [];
  let netMinor: number | null = 0;
  for (const line of lines) {
    const definition = policy.items.find((item) => item.item_id === line.itemId);
    if (!definition) {
      return null;
    }
    items.push({
      item_id: definition.item_id, item_name: definition.item_name,
      ...(definition.item_category !== undefined ? { item_category: definition.item_category } : {}),
      quantity: line.quantity,
      ...(line.netAmountMinor !== undefined && line.netAmountMinor % line.quantity === 0 ? { price: line.netAmountMinor / line.quantity / scale } : {}),
    });
    netMinor = netMinor !== null && line.netAmountMinor !== undefined ? netMinor + line.netAmountMinor : null;
    if (netMinor !== null && !isNonnegativeMinor(netMinor)) {
      return null;
    }
  }
  return { items, netMinor, scale };
}

function isPositiveMinor(value: number): boolean {
  return isNonnegativeMinor(value) && value > 0;
}

function isNonnegativeMinor(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0 && value <= ANALYTICS_LIMITS.money;
}

export interface AnalyticsPurchaseInput {
  transaction: AnalyticsTransaction;
  status: "pending" | "paid" | "canceled" | "refunded" | "disputed";
  paidAmountMinor: number;
  currency: string;
  lines: readonly AnalyticsCommerceLine[];
  complete: boolean;
  amountsReconciled: boolean;
  taxMinor?: number;
  coupon?: string;
  appLocale?: string;
  policy: AnalyticsPolicy;
}

interface AnalyticsRefundInput {
  transaction: AnalyticsTransaction;
  status: "pending" | "succeeded" | "failed" | "disputed" | "canceled";
  refundedAmountMinor: number;
  currency: string;
  netRefundMinor?: number;
  lines?: readonly AnalyticsCommerceLine[];
  complete?: boolean;
  appLocale?: string;
  policy: AnalyticsPolicy;
}
