/** @aiPurpose Prove delivery and retry semantics for future, partial and canceled fulfillment. */
import { expect, test } from "vitest";
import { canRetryFulfillment, emptyFulfillmentCounts, selectFulfillmentPhase, summarizePurchaseFulfillment } from "./fulfillment-summary";

test("future and canceled effects never claim delivery, including partially delivered purchases", () => {
  for (const counts of [{ scheduled: 2 }, { canceled: 2 }, { scheduled: 1, succeeded: 1 }, { canceled: 1, succeeded: 1 }]) {
    expect(summarizePurchaseFulfillment({ counts: { ...emptyFulfillmentCounts(), ...counts }, reviewRequired: false, paymentProcessingPending: false })).toBe("pending");
  }
  expect(summarizePurchaseFulfillment({ counts: { ...emptyFulfillmentCounts(), succeeded: 2 }, reviewRequired: false, paymentProcessingPending: false })).toBe("succeeded");
});

test("schedule and retry deadlines distinguish future plans, due work and waiting", () => {
  expect(selectFulfillmentPhase({ status: "scheduled", dueAt: 20, nextAttemptAt: null, now: 10 })).toBe("future");
  expect(selectFulfillmentPhase({ status: "scheduled", dueAt: 10, nextAttemptAt: null, now: 10 })).toBe("due");
  expect(selectFulfillmentPhase({ status: "retry_wait", dueAt: 5, nextAttemptAt: 20, now: 10 })).toBe("waiting_retry");
  expect(selectFulfillmentPhase({ status: "retry_wait", dueAt: 5, nextAttemptAt: 10, now: 10 })).toBe("retry_due");
});

test("pending intake and executable failures remain separate from delivery", () => {
  const counts = emptyFulfillmentCounts();
  expect(summarizePurchaseFulfillment({ counts, reviewRequired: false, paymentProcessingPending: true })).toBe("processing");
  expect(summarizePurchaseFulfillment({ counts, reviewRequired: true, paymentProcessingPending: false })).toBe("blocked");
  expect(canRetryFulfillment({ status: "blocked" })).toBe(true);
  expect(canRetryFulfillment({ status: "retry_wait" })).toBe(true);
  for (const status of ["scheduled", "pending", "processing", "succeeded", "canceled"] as const) {
    expect(canRetryFulfillment({ status })).toBe(false);
  }
});
