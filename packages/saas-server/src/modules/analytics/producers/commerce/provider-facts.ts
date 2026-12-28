import type { PaymentBinding } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { ANALYTICS_LIMITS, type AnalyticsCommerceLine } from "../../contracts";

export function selectConfirmedInvoiceAmount({ invoiceId, currency, invoiceAmountMinor, payments, complete }: {
  invoiceId: string;
  currency: string;
  invoiceAmountMinor: number;
  payments: readonly InvoicePaymentReceipt[];
  complete: boolean;
}): number | null {
  if (!complete || payments.length === 0 || payments.length > ANALYTICS_LIMITS.items) {
    return null;
  }
  const unique = new Map<string, InvoicePaymentReceipt>();
  for (const payment of payments) {
    if (!/^inpay_[A-Za-z0-9_]{1,90}$/.test(payment.id) || payment.invoiceId !== invoiceId || payment.currency !== currency || payment.status !== "paid"
      || (payment.kind !== "payment_intent" && payment.kind !== "charge")
      || !Number.isSafeInteger(payment.amountMinor) || payment.amountMinor <= 0) {
      return null;
    }
    const previous = unique.get(payment.id);
    if (previous && (previous.amountMinor !== payment.amountMinor || previous.kind !== payment.kind)) {
      return null;
    }
    unique.set(payment.id, payment);
  }
  const amountMinor = [...unique.values()].reduce((sum, payment) => sum + payment.amountMinor, 0);
  return Number.isSafeInteger(amountMinor) && amountMinor === invoiceAmountMinor ? amountMinor : null;
}

export function selectNativeCommerceLines({ binding, lines, itemId, currency, complete }: {
  binding: Pick<PaymentBinding, "productId" | "priceId">;
  lines: readonly CommerceProviderLine[];
  itemId: string;
  currency: string;
  complete: boolean;
}): AnalyticsCommerceLine[] | null {
  if (!complete || lines.length === 0 || lines.length > ANALYTICS_LIMITS.items) {
    return null;
  }
  const mapped: AnalyticsCommerceLine[] = [];
  for (const line of lines) {
    if (!/^(?:il_|li_)[A-Za-z0-9_]{1,90}$/.test(line.id) || line.priceId !== binding.priceId || line.productId !== binding.productId || line.currency !== currency
      || line.proration || line.amountMinor < 0 || !Number.isSafeInteger(line.amountMinor)
      || !Number.isSafeInteger(line.quantity) || line.quantity < 1) {
      return null;
    }
    if (line.netAmountMinor !== undefined && (!Number.isSafeInteger(line.netAmountMinor) || line.netAmountMinor < 0 || line.netAmountMinor > line.amountMinor)) {
      return null;
    }
    mapped.push({
      lineKey: line.id,
      itemId,
      quantity: line.quantity,
      ...(line.netAmountMinor !== undefined ? { netAmountMinor: line.netAmountMinor } : {}),
    });
  }
  return mapped;
}

export function selectRefundInvoiceAllocation({ payments, complete }: {
  payments: readonly Pick<InvoicePaymentReceipt, "invoiceId" | "status" | "amountMinor">[];
  complete: boolean;
}): string | null {
  if (!complete) {
    return null;
  }
  const invoiceIds = new Set(payments.filter((payment) => payment.status === "paid" && payment.amountMinor > 0)
    .map((payment) => payment.invoiceId));
  const invoiceId = [...invoiceIds][0];
  return invoiceIds.size === 1 && typeof invoiceId === "string" ? invoiceId : null;
}

interface InvoicePaymentReceipt {
  id: string;
  invoiceId: string | undefined;
  currency: string;
  status: string;
  kind: string;
  amountMinor: number;
}

interface CommerceProviderLine {
  id: string;
  productId: string | undefined;
  priceId: string | undefined;
  quantity: number;
  currency: string;
  amountMinor: number;
  proration: boolean;
  netAmountMinor?: number;
}
