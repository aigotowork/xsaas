/** @aiPurpose Preserve staff cancellation retries and customer invoice scope through injected capabilities. */
import { describe, expect, test, vi } from "vitest";
import { DEFAULT_PLAN_ID, TEAM_PLAN_IDS, TEAM_PLANS } from "@xsaas/app/config/constants/plans.ts";
import { createTeamBillingAdministration } from "./service";

vi.mock("server-only", () => ({}));

describe("staff subscription billing", () => {
  test("no recorded subscription performs no provider or settlement work", async () => {
    const context = fixture();
    context.repo.findSubscriptionId.mockResolvedValue(null);
    expect(await context.service.cancelTeamSubscriptionAsAdmin({ teamId: "team", reason: "staff" })).toEqual({ cancelled: false });
    expect(context.provider.cancelSubscription).not.toHaveBeenCalled();
    expect(context.reconcileSubscription).not.toHaveBeenCalled();
    expect(context.settleRecordedSubscription).not.toHaveBeenCalled();
  });

  test("a queued cancellation uses the original ID without replacing it from a new subscription", async () => {
    const context = fixture();
    expect(await context.service.cancelTeamSubscriptionAsAdmin({ teamId: "team", subscriptionId: "sub_original", reason: "staff" })).toEqual({ cancelled: true });
    expect(context.repo.findSubscriptionId).not.toHaveBeenCalled();
    expect(context.provider.cancelSubscription).toHaveBeenCalledWith({ subscriptionId: "sub_original", reason: "staff" });
    expect(context.reconcileSubscription).toHaveBeenCalledWith({ subscription: context.receipt });
    expect(context.settleRecordedSubscription).not.toHaveBeenCalled();
  });

  test("an already missing provider subscription follows the recorded settlement path", async () => {
    const context = fixture();
    context.provider.cancelSubscription.mockResolvedValue(null);
    expect(await context.service.cancelTeamSubscriptionAsAdmin({ teamId: "team", reason: "staff" })).toEqual({ cancelled: true });
    expect(context.settleRecordedSubscription).toHaveBeenCalledWith({ teamId: "team", recordedSubscriptionId: "sub_current" });
    expect(context.reconcileSubscription).not.toHaveBeenCalled();
  });

  test("an unknown provider outcome stays retryable without claiming local settlement", async () => {
    const context = fixture();
    const failure = new Error("response lost");
    context.provider.cancelSubscription.mockRejectedValue(failure);
    await expect(context.service.cancelTeamSubscriptionAsAdmin({ teamId: "team", reason: "staff" })).rejects.toBe(failure);
    expect(context.reconcileSubscription).not.toHaveBeenCalled();
    expect(context.settleRecordedSubscription).not.toHaveBeenCalled();
  });

  test("risk reads all listed customer invoices and includes every team member", async () => {
    const context = fixture();
    expect(await context.service.getTeamBillingRisk({ teamId: "team" })).toMatchObject({
      teamId: "team", memberCount: 3,
      openInvoices: { count: 2, totalAmount: 350, currency: "usd" },
    });
    expect(context.provider.listOpenInvoices).toHaveBeenCalledWith({ customerId: "customer", limit: expect.any(Number) });
  });

  test.each(TEAM_PLAN_IDS)("risk displays the resolved catalog plan %s", async (planId) => {
    const context = fixture({ subscriptionPlanId: planId });
    expect(await context.service.getTeamBillingRisk({ teamId: "team" })).toMatchObject({
      planId: TEAM_PLANS[planId].id, plan: TEAM_PLANS[planId],
    });
  });

  test.each([null, "retired-plan-v1"])("risk preserves the default display fallback for stored plan %s", async (subscriptionPlanId) => {
    const context = fixture({ subscriptionPlanId });
    expect(await context.service.getTeamBillingRisk({ teamId: "team" })).toMatchObject({
      planId: DEFAULT_PLAN_ID, plan: TEAM_PLANS[DEFAULT_PLAN_ID],
    });
  });

  test("an invoice outage preserves the existing impact summary fallback", async () => {
    const context = fixture();
    context.provider.listOpenInvoices.mockRejectedValue(new Error("provider unavailable"));
    expect(await context.service.getTeamBillingRisk({ teamId: "team" })).toMatchObject({
      teamId: "team", openInvoices: { count: 0, totalAmount: 0, currency: null },
    });
  });

  test("independent providers never share a native subscription receipt", async () => {
    const first = fixture();
    const second = fixture();
    await first.service.cancelTeamSubscriptionAsAdmin({ teamId: "team", reason: "staff" });
    expect(first.reconcileSubscription).toHaveBeenCalledWith({ subscription: first.receipt });
    expect(second.provider.cancelSubscription).not.toHaveBeenCalled();
    expect(second.reconcileSubscription).not.toHaveBeenCalled();
  });
});

function fixture({ subscriptionPlanId = DEFAULT_PLAN_ID }: { subscriptionPlanId?: string | null } = {}) {
  const receipt = { id: "native-provider-receipt" };
  const repo = {
    findRiskTeam: vi.fn(async () => ({
      id: "team", name: "Workspace", slug: "workspace", memberCount: 3,
      subscriptionPlanId, subscriptionInterval: null,
      subscriptionStatus: "active", stripeCustomerId: "customer", stripeSubscriptionId: "sub_current",
    })),
    findSubscriptionId: vi.fn(async (): Promise<string | null> => "sub_current"),
  };
  const provider = {
    listOpenInvoices: vi.fn(async () => [{ amountDue: 100, currency: "usd" }, { amountDue: 250, currency: "usd" }]),
    cancelSubscription: vi.fn(async (): Promise<typeof receipt | null> => receipt),
  };
  const reconcileSubscription = vi.fn(async () => undefined);
  const settleRecordedSubscription = vi.fn(async () => undefined);
  const service = createTeamBillingAdministration({ repo, provider, reconcileSubscription, settleRecordedSubscription });
  return { service, receipt, repo, provider, reconcileSubscription, settleRecordedSubscription };
}
