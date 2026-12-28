/** @aiPurpose Select delivery summaries without confusing future or canceled effects with delivery. */
import type { Fulfillment } from "../fulfillment/contracts";

export interface FulfillmentCounts {
  scheduled: number;
  pending: number;
  processing: number;
  retry_wait: number;
  blocked: number;
  succeeded: number;
  canceled: number;
}

/** @aiPurpose Initialize counts for each persisted effect state. @aiUsage Accumulate states before deriving a purchase delivery summary. */
export function emptyFulfillmentCounts(): FulfillmentCounts {
  return { scheduled: 0, pending: 0, processing: 0, retry_wait: 0, blocked: 0, succeeded: 0, canceled: 0 };
}

/** @aiPurpose Distinguish actual delivery from waiting, partial plans and canceled effects. @aiUsage Use the same selector for customer and staff summaries. */
export function summarizePurchaseFulfillment({ counts, reviewRequired, paymentProcessingPending }: {
  counts: FulfillmentCounts; reviewRequired: boolean; paymentProcessingPending: boolean;
}): "pending" | "blocked" | "processing" | "succeeded" {
  if (reviewRequired || counts.blocked > 0) {
    return "blocked";
  }
  if (counts.pending + counts.processing + counts.retry_wait > 0 || paymentProcessingPending) {
    return "processing";
  }
  // Future and canceled effects never prove delivery, including mixed partial delivery.
  return counts.succeeded > 0 && counts.scheduled + counts.canceled === 0 ? "succeeded" : "pending";
}

/** @aiPurpose Expose the supported manual recovery states. @aiUsage Use for existing fulfillment retry actions. */
export function canRetryFulfillment(input: { status: Fulfillment["status"] }): boolean {
  return input.status === "blocked" || input.status === "retry_wait";
}

export type FulfillmentPhase = "future" | "due" | "processing" | "waiting_retry" | "retry_due" | "blocked" | "succeeded" | "canceled";

/** @aiPurpose Interpret due times and retry deadlines without changing persisted state. @aiUsage Pass one observation time for the whole query page. */
export function selectFulfillmentPhase({ status, dueAt, nextAttemptAt, now }: {
  status: Fulfillment["status"]; dueAt: number; nextAttemptAt: number | null; now: number;
}): FulfillmentPhase {
  if (status === "succeeded" || status === "canceled" || status === "blocked" || status === "processing") {
    return status;
  }
  if (dueAt > now) {
    return "future";
  }
  if (status === "retry_wait") {
    return nextAttemptAt !== null && nextAttemptAt > now ? "waiting_retry" : "retry_due";
  }
  return "due";
}
