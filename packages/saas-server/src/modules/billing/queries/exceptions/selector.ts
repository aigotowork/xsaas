/** @aiPurpose Select read-only investigation rules without conferring payment or settlement authority. */
import type { BillingExceptionCategory } from "./contracts";

export const BILLING_EXCEPTION_POLICY = {
  fulfillmentDelayMs: 5 * 60_000,
  paymentDelayMs: 15 * 60_000,
  usageStaleMs: 60 * 60_000,
} as const;

/** Read-only investigation rules. A deadline never certifies settlement or releases a hold. */
export function selectBillingExceptionRule({
  category,
  observedAt,
}: {
  category: BillingExceptionCategory;
  observedAt: number;
}): ExceptionRule {
  switch (category) {
    case "fulfillment_blocked":
      return {
        source: "fulfillment",
        statuses: ["blocked"],
        dueBefore: observedAt,
      };
    case "fulfillment_retry_wait":
      return {
        source: "fulfillment",
        statuses: ["retry_wait"],
        dueBefore: observedAt,
      };
    case "fulfillment_overdue":
      return {
        source: "fulfillment",
        statuses: ["scheduled", "pending", "processing"],
        dueBefore: observedAt - BILLING_EXCEPTION_POLICY.fulfillmentDelayMs,
      };
    case "payment_delayed":
      return {
        source: "payment",
        statuses: ["paid"],
        unprocessed: true,
        recordedBefore: observedAt - BILLING_EXCEPTION_POLICY.paymentDelayMs,
        requiresReview: false,
      };
    case "payment_review":
      return {
        source: "payment",
        statuses: ["refunded", "disputed"],
        unprocessed: false,
        recordedBefore: observedAt,
        requiresReview: true,
      };
    case "usage_reconciliation":
      return {
        source: "operation",
        statuses: ["reconciliation_required"],
        updatedBefore: observedAt,
      };
    case "usage_stale":
      return {
        source: "operation",
        statuses: ["reserved", "started"],
        updatedBefore: observedAt - BILLING_EXCEPTION_POLICY.usageStaleMs,
      };
  }
}

export type ExceptionRule =
  | { source: "fulfillment"; statuses: string[]; dueBefore: number }
  | {
      source: "payment";
      statuses: string[];
      unprocessed: boolean;
      recordedBefore: number;
      requiresReview: boolean;
    }
  | { source: "operation"; statuses: string[]; updatedBefore: number };
