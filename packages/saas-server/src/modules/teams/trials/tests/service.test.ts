/** @aiPurpose Verify stable trial retries, original receipts and retained unknown results without SDK or database mocks. */
import { expect, test, vi } from "vitest";
import { PAID_PLAN_IDS, TEAM_PLANS } from "@xsaas/app/config/constants/plans.ts";
import { createTeamTrialService } from "../service";
import type { TeamTrialDependencies, TrialSubscription } from "../contracts";
import type { TrialReservation } from "../model/index";
import { matchesTrialAttempt } from "../model/index";
vi.mock("server-only", () => ({}));

const NOW = new Date("2026-01-01T00:00:00Z");
const PLAN_ID = PAID_PLAN_IDS.find((id) => (TEAM_PLANS[id].trialDays ?? 0) > 0);
const attempt = { id: "attempt-original", teamId: "team_1", userId: "u1", setupIntentId: "seti", planId: PLAN_ID ?? "",
  interval: "month", customerId: "customer", paymentMethodId: "payment", priceId: "price", trialDays: 14, isResume: true };
const subscription = { id: "subscription", status: "trialing" };

function fixture(): TeamTrialDependencies<TrialSubscription> {
  return {
    now: () => NOW,
    repo: {
      acquireTrialAttempt: vi.fn(async () => attempt), releaseTrialReservation: vi.fn(async () => undefined),
      recordReservationSubscription: vi.fn(async () => undefined), recordOrphanedSubscription: vi.fn(async () => undefined),
      markReservationRecoveryAttempt: vi.fn(async () => undefined), findStaleTrialReservations: vi.fn(async () => []), getRecordedSubscription: vi.fn(async () => null),
    },
    billing: {
      retrieveSetupIntent: vi.fn(async () => ({ customerId: "customer", paymentMethodId: "payment", status: "succeeded", metadata: { teamId: "team_1", planId: PLAN_ID ?? "", interval: "month" } })),
      createSubscription: vi.fn(async () => subscription), retrieveSubscription: vi.fn(async () => subscription), cancelSubscription: vi.fn(async () => ({ id: "subscription", status: "canceled" })),
      ensureCustomer: vi.fn(async () => "customer"), settleRecordedSubscription: vi.fn(async () => undefined), claimTeamSubscription: vi.fn(async () => true),
      reconcileSubscription: vi.fn(async () => undefined), markUserTrialUsed: vi.fn(async () => undefined),
      getPlanTerms: () => ({ trialDays: 14, priceId: "price" }), hasEnded: (value) => value.status === "canceled",
      consumedTrial: (value) => value.status === "trialing", isDefiniteFailure: () => false, isPaymentMethodRejection: () => false, isMissing: () => false,
    },
  };
}

const complete = { teamId: "team_1", userId: "u1", actingUserEmail: "user@example.com", setupIntentId: "seti" };

test("trial matching resumes its identity despite changed provider configuration", () => {
  expect(matchesTrialAttempt({ attempt, params: { ...attempt, priceId: "new-price", customerId: "new-customer", trialDays: 7 } })).toBe(true);
  expect(matchesTrialAttempt({ attempt, params: { ...attempt, setupIntentId: "other-intent" } })).toBe(false);
});

test.skipIf(!PLAN_ID)("unknown provider results retain the original attempt and never release its gate", async () => {
  const deps = fixture();
  const unknown = new Error("provider connection lost");
  deps.billing.createSubscription = vi.fn(async () => { throw unknown; });
  await expect(createTeamTrialService(deps).completeTrialSubscription(complete)).rejects.toBe(unknown);
  expect(deps.billing.createSubscription).toHaveBeenCalledWith(attempt);
  expect(deps.repo.markReservationRecoveryAttempt).toHaveBeenCalledWith({ id: attempt.id, lastError: unknown.name });
  expect(deps.repo.releaseTrialReservation).not.toHaveBeenCalled();
});

test.skipIf(!PLAN_ID)("proven request rejection releases the attempt before exposing the refusal", async () => {
  const deps = fixture();
  const rejection = new Error("invalid method");
  deps.billing.createSubscription = vi.fn(async () => { throw rejection; });
  deps.billing.isDefiniteFailure = () => true;
  deps.billing.isPaymentMethodRejection = () => true;
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    await expect(createTeamTrialService(deps).completeTrialSubscription(complete)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(deps.repo.releaseTrialReservation).toHaveBeenCalledWith({ teamId: "team_1", userId: "u1" });
  } finally {
    log.mockRestore();
  }
});

test.skipIf(!PLAN_ID)("reconciliation receives the exact observed receipt before user stamp and release", async () => {
  const deps = fixture();
  const order: string[] = [];
  deps.repo.recordReservationSubscription = vi.fn(async () => { order.push("record"); });
  deps.billing.reconcileSubscription = vi.fn<TeamTrialDependencies<TrialSubscription>["billing"]["reconcileSubscription"]>(async ({ subscription: receipt }) => { expect(receipt).toBe(subscription); order.push("reconcile"); });
  deps.billing.markUserTrialUsed = vi.fn(async () => { order.push("stamp"); });
  deps.repo.releaseTrialReservation = vi.fn(async () => { order.push("release"); });
  await createTeamTrialService(deps).completeTrialSubscription(complete);
  expect(order).toEqual(["record", "reconcile", "stamp", "release"]);
});

test("recovery replays immutable persisted inputs and preserves the original cron time", async () => {
  const deps = fixture();
  const reservation: TrialReservation = { ...attempt, createdAt: new Date(NOW.getTime() - 3600000), stripeSubscriptionId: null, orphanedSubscriptionId: null };
  deps.repo.findStaleTrialReservations = vi.fn(async () => [reservation]);
  expect(await createTeamTrialService(deps).settleStaleTrialReservations({ now: NOW })).toBe(1);
  expect(deps.billing.createSubscription).toHaveBeenCalledWith(expect.objectContaining({ id: attempt.id, priceId: attempt.priceId, paymentMethodId: attempt.paymentMethodId }));
  expect(deps.repo.findStaleTrialReservations).toHaveBeenCalledWith({ createdBefore: new Date(NOW.getTime() - 1800000), recoveredBefore: new Date(NOW.getTime() - 1800000), limit: 20 });
});
