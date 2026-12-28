/** @aiPurpose Preserve required post-write session effects at the real subscription application boundary. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { STRIPE_SUBSCRIPTION_TRANSITION_POLICY } from "@xsaas/saas-server/modules/billing/subscriptions/model/lifecycle.ts";
import { createApplicationTeamSubscriptionCommands } from "./subscriptions";
import { reconcileTeamFromSubscription } from "@xsaas/saas-server/composition/billing/subscriptions.ts";
import { workspace } from "@xsaas/saas-server/modules/teams/tests/fixture.ts";

const { findTeam, retrieve, cancel, update, reconcile, enqueue } = vi.hoisted(() => ({
  findTeam: vi.fn(), retrieve: vi.fn(), cancel: vi.fn(), update: vi.fn(), reconcile: vi.fn(), enqueue: vi.fn(async () => undefined),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({ getDB: () => ({ query: { teamTable: { findFirst: findTeam } } }) }));
vi.mock("@xsaas/saas-server/composition/teams/authority.ts", () => ({ requireTeamPermission: vi.fn(async () => ({ userId: "user-1", user: { id: "user-1", email: "owner@example.com" } })) }));
vi.mock("@xsaas/app/server/billing.ts", () => ({ applicationBilling: {
  installed: true, getProvider: async () => ({ subscriptions: { retrieve, cancel, update } }),
  isEnabled: () => true, isCheckoutEnabled: () => true, getPortalConfigurationId: () => undefined,
} }));
vi.mock("@xsaas/saas-server/composition/scheduler/index.ts", () => ({ createApplicationSchedulerService: () => ({ enqueueTeamSessionsRefresh: enqueue }) }));
vi.mock("@xsaas/saas-server/composition/promotion/index.ts", () => ({ createApplicationCheckoutDiscountService: vi.fn(),
  createApplicationLegacyCheckoutService: () => ({ admit: vi.fn(), createSubscription: vi.fn(), verifyScope: vi.fn() }),
}));
vi.mock("@xsaas/saas-server/composition/teams/trials.ts", () => ({ createApplicationTeamTrialService: vi.fn() }));
vi.mock("@xsaas/saas-server/composition/billing/subscriptions.ts", () => ({
  createApplicationBillingSubscriptions: () => ({ claimTeamSubscription: vi.fn(), ensureStripeCustomer: vi.fn(), isTrialEligible: vi.fn(),
    reconcileTeamFromSubscription: reconcile, settleRecordedSubscription: vi.fn() }),
  claimTeamSubscription: vi.fn(), ensureStripeCustomer: vi.fn(), isTrialEligible: vi.fn(),
  reconcileTeamFromSubscription: reconcile, settleRecordedSubscription: vi.fn(),
}));

const team = workspace({ id: "team-1", stripeSubscriptionId: "sub_123" });
const clearedStatuses = Object.entries(STRIPE_SUBSCRIPTION_TRANSITION_POLICY)
  .filter(([, policy]) => policy.subscription === "clear").map(([status]) => status);
beforeEach(() => {
  findTeam.mockResolvedValue(team);
});
afterEach(() => {
  vi.clearAllMocks();
});

test("resume persists the live paid status with required effects before refusing a closed invoice", async () => {
  const paid = { id: "sub_123", status: "active", latest_invoice: { confirmation_secret: { client_secret: "secret" } } };
  retrieve.mockResolvedValue(paid);
  await expect(createApplicationTeamSubscriptionCommands().resumePayment({ teamId: team.id }))
    .rejects.toMatchObject({ code: "PRECONDITION_FAILED", messageKey: "Client.Dashboard.Billing.errorNoOpenPayment" });
  const effects = vi.mocked(reconcileTeamFromSubscription).mock.calls[0]?.[0].effects;
  expect(reconcileTeamFromSubscription).toHaveBeenCalledWith({ subscription: paid, effects });
  expect(effects).toBeDefined();
  expect(enqueue).not.toHaveBeenCalled();
  await effects?.enqueueTeamSessionsRefresh(team.id);
  expect(enqueue).toHaveBeenCalledWith(team.id);
});

test.each(clearedStatuses)("terminal %s reconciliation receives required effects without a provider write", async (status) => {
  const current = { id: "sub_123", status };
  retrieve.mockResolvedValue(current);
  await expect(createApplicationTeamSubscriptionCommands().cancelSubscription({ teamId: team.id, atPeriodEnd: false }))
    .resolves.toEqual({ success: true, canceledNow: true });
  expect(cancel).not.toHaveBeenCalled();
  expect(update).not.toHaveBeenCalled();
  const effects = vi.mocked(reconcileTeamFromSubscription).mock.calls[0]?.[0].effects;
  expect(reconcileTeamFromSubscription).toHaveBeenCalledWith({ subscription: current, effects });
  expect(effects).toBeDefined();
  expect(enqueue).not.toHaveBeenCalled();
  await effects?.enqueueTeamSessionsRefresh(team.id);
  expect(enqueue).toHaveBeenCalledWith(team.id);
});
