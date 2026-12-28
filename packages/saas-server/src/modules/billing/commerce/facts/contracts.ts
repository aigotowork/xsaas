/** @aiPurpose Trusted monetary snapshots and explicit history completeness for rebate consumers. */
import type { BillingTarget, DefinitionRef } from "../../catalog/contracts";
import type { ProviderScope } from "../contracts";

export interface ActualDiscount {
  discountId: string | null;
  couponId: string | null;
  promotionCodeId: string | null;
  amountMinor: number | null;
}

export interface MonetaryLine {
  lineId: string;
  productId: string | null;
  priceId: string | null;
  quantity: number | null;
  grossMinor: number | null;
  discountMinor: number | null;
  taxMinor: number | null;
  totalMinor: number | null;
}

export interface PaymentRefund {
  refundId: string;
  chargeId: string;
  amountMinor: number;
  status: string;
  occurredAt: number;
}

// Financial identity is scoped invoice or PaymentIntent identity, never a webhook event or line.
export interface TrustedPaymentSnapshot extends ProviderScope {
  paymentId: string;
  eventId: string;
  eventCreatedAt: number;
  observedAt: number;
  source: "native_checkout" | "legacy_subscription";
  purchaseId: string | null;
  productRefs: DefinitionRef[];
  target: BillingTarget;
  buyerId: string | null;
  customerId: string;
  subscriptionId: string | null;
  checkoutSessionId: string | null;
  invoiceId: string | null;
  paymentIntentIds: string[];
  chargeIds: string[];
  state: "pending" | "paid" | "free" | "failed";
  paidAt: number | null;
  currency: string | null;
  grossMinor: number | null;
  discountMinor: number | null;
  taxMinor: number | null;
  totalMinor: number | null;
  creditMinor: number | null;
  cashPaidMinor: number | null;
  eligibleCashMinor: number | null;
  refundedMinor: number | null;
  eligibleRefundedMinor: number | null;
  refundAllocation: "none" | "full" | "single_line" | "review";
  disputed: boolean;
  disputeIds: string[];
  lines: MonetaryLine[];
  discounts: ActualDiscount[];
  discountAllowsReferral?: boolean | null;
  refunds: PaymentRefund[];
  completeness: "complete" | "review";
  reviewReasons: string[];
}

export interface TrustedPaymentHistory {
  payments: TrustedPaymentSnapshot[];
  nextCursor: string | null;
  // Observing webhooks cannot prove no earlier payment exists; first-N policy must check this.
  historyComplete: boolean;
  // Local snapshot enumeration is independent of the provider coverage checkpoint.
  paymentsComplete: boolean;
  completeThrough: number | null;
}

export interface PaymentHistoryProgress {
  status: "scanning" | "complete" | "review";
  completeThrough: number | null;
  reviewReason: string | null;
}

/** @aiPurpose Observe retained scan coverage without claiming the candidate payment is covered. @aiUsage Null progress means no retained scan; completion still requires the original paid-time fence. */
export interface PaymentHistoryCoverage {
  progress: PaymentHistoryProgress | null;
  scanId: string | null;
  cutoff: number | null;
  updatedAt: number | null;
  phase: "invoices" | "sessions" | "complete" | "review" | null;
  customersCompleted: number;
  customerCount: number;
}

/** @aiPurpose Supply original evidence and bounded observations of that same payment. @aiUsage complete covers this local read only; it never proves provider-history coverage or payment absence. */
export interface TrustedPaymentEvidence {
  original: TrustedPaymentSnapshot | null;
  observations: TrustedPaymentSnapshot[];
  complete: boolean;
}

export interface TrustedPaymentReader {
  getPaymentEvidence(input: { scope: ProviderScope; paymentId: string; eventId: string }): Promise<TrustedPaymentEvidence>;
  getPayment(input: { paymentId: string }): Promise<TrustedPaymentSnapshot | null>;
  listPayments(input: { buyerId: string; scope?: ProviderScope; limit?: number; cursor?: string }): Promise<TrustedPaymentHistory>;
}
