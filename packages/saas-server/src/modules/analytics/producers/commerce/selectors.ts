import { analyticsTransactionId, mapAnalyticsPurchase, mapAnalyticsRefund } from "../../catalog/commerce";
import { createAnalyticsEvent } from "../../catalog/events";
import type { AnalyticsCommerceLine, AnalyticsEvent, AnalyticsPolicy, AnalyticsTransaction, AnalyticsValue } from "../../contracts";

interface CommerceRefundFact {
  id: string;
  status: "pending" | "succeeded" | "failed" | "canceled";
  amountMinor: number;
  occurredAt: number;
}

type CommerceSource = "native_purchase" | "legacy_subscription";

export function parseCommerceRecoveryCursor(value: string | null): { occurredAt: number; id: string } | null {
  if (!value || value.length > 256) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed && typeof parsed === "object" && "occurredAt" in parsed && "id" in parsed
      && typeof parsed.occurredAt === "number" && Number.isSafeInteger(parsed.occurredAt) && parsed.occurredAt >= 0
      && typeof parsed.id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(parsed.id)) {
      return { occurredAt: parsed.occurredAt, id: parsed.id };
    }
  } catch {
    return null;
  }
  return null;
}

export function selectAnalyticsTransaction({
  namespace,
  kind,
  invoiceId,
  paymentIntentId,
}: {
  namespace: string;
  kind: "subscription" | "one_time";
  invoiceId?: string;
  paymentIntentId?: string;
}): AnalyticsTransaction | null {
  if (kind === "subscription") {
    return invoiceId ? { namespace, kind: "invoice", id: invoiceId } : null;
  }
  return paymentIntentId ? { namespace, kind: "payment_intent", id: paymentIntentId } : null;
}

export function selectCommercePurchase({
  source,
  transaction,
  status,
  paidAmountMinor,
  currency,
  lines,
  complete,
  amountsReconciled,
  taxMinor,
  coupon,
  appLocale,
  policy,
}: {
  source: CommerceSource;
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
}): CommercePurchaseSelection {
  if (source !== "native_purchase") {
    return { event: null, reason: "legacy_subscription_source" };
  }
  if (status !== "paid") {
    return { event: null, reason: "payment_not_confirmed" };
  }
  if (paidAmountMinor === 0) {
    return { event: null, reason: "zero_payment" };
  }
  const event = mapAnalyticsPurchase({
    transaction,
    status,
    paidAmountMinor,
    currency,
    lines,
    complete,
    amountsReconciled,
    taxMinor,
    coupon,
    appLocale,
    policy,
  });
  if (!event) {
    return { event: null, reason: "purchase_facts_incomplete" };
  }
  const sourceKey = commercePurchaseSourceKey(transaction);
  return sourceKey ? { event, sourceKey } : { event: null, reason: "invalid_transaction" };
}

export function selectCommerceRefunds({
  source,
  transaction,
  currency,
  refunds,
  appLocale,
  policy,
}: {
  source: CommerceSource;
  transaction: AnalyticsTransaction;
  currency: string;
  refunds: readonly CommerceRefundFact[];
  appLocale?: string;
  policy: AnalyticsPolicy;
}): CommerceRefundSelection[] {
  if (source !== "native_purchase") {
    return [];
  }
  const uniqueRefunds = selectUniqueRefunds(refunds);
  if (!uniqueRefunds) {
    return [];
  }
  return uniqueRefunds.flatMap((refund) => {
    if (refund.status !== "succeeded" || !Number.isSafeInteger(refund.amountMinor) || refund.amountMinor <= 0) {
      return [];
    }
    const event = mapAnalyticsRefund({
      transaction,
      status: refund.status,
      refundedAmountMinor: refund.amountMinor,
      currency,
      appLocale,
      policy,
    });
    const sourceKey = commerceRefundSourceKey({ transaction, refundId: refund.id });
    return event && sourceKey ? [{ event, sourceKey, occurredAt: refund.occurredAt }] : [];
  });
}

export function selectSubscriptionStatusChange({
  source,
  subscriptionId,
  eventId,
  previousStatus,
  status,
  confirmedTransition,
  itemId,
  occurredAt,
  appLocale,
  policy,
}: {
  source: CommerceSource;
  subscriptionId: string;
  eventId: string;
  previousStatus: AnalyticsValue<"subscription_status"> | null;
  status: AnalyticsValue<"subscription_status">;
  confirmedTransition: boolean;
  itemId: string;
  occurredAt: number;
  appLocale?: string;
  policy: AnalyticsPolicy;
}): CommerceStatusSelection {
  if (source !== "native_purchase") {
    return { event: null, reason: "legacy_subscription_source" };
  }
  if (!confirmedTransition || previousStatus === status) {
    return { event: null, reason: "status_unchanged" };
  }
  const params = { subscription_status: status, item_id: itemId, ...(appLocale ? { app_locale: appLocale } : {}) };
  const event = createAnalyticsEvent({ name: "subscription_status_changed", source: "commerce", params, policy });
  if (event?.name !== "subscription_status_changed") {
    return { event: null, reason: "status_facts_incomplete" };
  }
  const sourceKey = `commerce:subscription:${subscriptionId}:${eventId}`;
  return sourceKey.length <= 256 ? { event, sourceKey, occurredAt } : { event: null, reason: "invalid_source_key" };
}

export function commercePurchaseSourceKey(transaction: AnalyticsTransaction): string | null {
  const transactionId = analyticsTransactionId(transaction);
  return transactionId ? `commerce:purchase:${transactionId}` : null;
}

export function commerceRefundSourceKey({ transaction, refundId }: { transaction: AnalyticsTransaction; refundId: string }): string | null {
  const transactionId = analyticsTransactionId(transaction);
  return transactionId && /^re_[A-Za-z0-9_]{1,90}$/.test(refundId) ? `commerce:refund:${transactionId}:${refundId}` : null;
}

function selectUniqueRefunds(refunds: readonly CommerceRefundFact[]): CommerceRefundFact[] | null {
  const unique = new Map<string, CommerceRefundFact>();
  for (const refund of refunds) {
    const previous = unique.get(refund.id);
    if (previous && previous.amountMinor !== refund.amountMinor) {
      return null;
    }
    if (!previous || refund.status === "succeeded") {
      unique.set(refund.id, refund);
    }
  }
  return [...unique.values()].sort((first, second) => first.occurredAt - second.occurredAt || first.id.localeCompare(second.id));
}

interface CommercePurchaseSelection {
  event: AnalyticsEvent<"purchase"> | null;
  sourceKey?: string;
  reason?: string;
}

export interface CommerceRefundSelection {
  event: AnalyticsEvent<"refund">;
  sourceKey: string;
  occurredAt: number;
}

interface CommerceStatusSelection {
  event: AnalyticsEvent<"subscription_status_changed"> | null;
  sourceKey?: string;
  occurredAt?: number;
  reason?: string;
}
