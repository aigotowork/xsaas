/** @aiPurpose Native transport handlers accept replaceable Billing capabilities without application defaults. */
import { call } from "@orpc/server";
import { expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { TeamOperationContext } from "@xsaas/saas-server/modules/teams/index.ts";
import type { BillingCustomer, BillingTeamReader } from "@xsaas/saas-server/modules/billing/index.ts";
import { billingPlatformRouter } from "./billing-platform";
import { billingRouter } from "./billing";
vi.mock("server-only", () => ({}));

test("customer transport maps the supplied read and exact checkout command", async () => {
  const target = { workspaceId: "team-fixture" };
  const summary = { enabled: false, target, entitlements: [], grants: [], balances: [] };
  const checkout = { purchaseId: "purchase-fixture", payment: "pending" as const, url: "https://checkout.invalid/session" };
  const billing: BillingCustomer = {
    entitlements: {
      getSummary: vi.fn<BillingCustomer["entitlements"]["getSummary"]>().mockResolvedValue(summary),
      check: vi.fn(), admitCapacity: vi.fn(),
    },
    history: { listUsage: vi.fn(), listEvents: vi.fn(), getOperation: vi.fn(), listPurchases: vi.fn(), listFulfillments: vi.fn() },
    commerce: { startCheckout: vi.fn<BillingCustomer["commerce"]["startCheckout"]>().mockResolvedValue(checkout) },
  };
  const operation = operationFixture();
  const getTeamAnalyticsAttribution = vi.fn<TeamOperationContext["getTeamAnalyticsAttribution"]>().mockResolvedValue({ sourceSurface: "system", contextId: null });
  const options = { context: { billing, operation, getTeamAnalyticsAttribution } };
  expect(await call(billingPlatformRouter.getBillingEntitlements, { params: { teamId: target.workspaceId }, query: {} }, options)).toEqual(summary);
  expect(billing.entitlements.getSummary).toHaveBeenCalledWith({ target });
  expect(operation.authorize).toHaveBeenCalledOnce();
  expect(operation.authorize.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(billing.entitlements.getSummary).mock.invocationCallOrder[0]);
  const body = { productRef: { id: "product", revision: 1 }, quantity: 1, requestKey: "original-request" };
  const checkoutOperation = operationFixture();
  expect(await call(billingPlatformRouter.startBillingCheckout, { params: { teamId: target.workspaceId }, body }, { context: { billing, operation: checkoutOperation, getTeamAnalyticsAttribution } })).toEqual(checkout);
  expect(billing.commerce.startCheckout).toHaveBeenCalledWith({ ...body, target: { ...target, resource: undefined } });
  expect(checkoutOperation.authorize).toHaveBeenCalledOnce();
  expect(checkoutOperation.authorize.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(billing.commerce.startCheckout).mock.invocationCallOrder[0]);

  const refusedOperation = operationFixture();
  const failure = new Error("operation admission unavailable");
  refusedOperation.authorize.mockRejectedValue(failure);
  await expect(call(billingPlatformRouter.startBillingCheckout, { params: { teamId: target.workspaceId }, body }, { context: { billing, operation: refusedOperation, getTeamAnalyticsAttribution } })).rejects.toBe(failure);
  expect(billing.commerce.startCheckout).toHaveBeenCalledOnce();
});

test("the legacy mirror route receives only its authorized local reader", async () => {
  const summary = { planId: "plan", planName: "Plan", status: null, interval: null, addons: {}, planExpiresAt: null,
    cancelAtPeriodEnd: false, needsPaymentAction: false };
  const billingTeams: BillingTeamReader = { getSummary: vi.fn<BillingTeamReader["getSummary"]>().mockResolvedValue(summary) };
  const operation = operationFixture();
  expect(await call(billingRouter.getTeamBilling, { params: { teamId: "team-fixture" } }, { context: { billingTeams, operation } })).toEqual(summary);
  expect(billingTeams.getSummary).toHaveBeenCalledWith({ teamId: "team-fixture" });
  expect(operation.authorize).toHaveBeenCalledOnce();
  expect(operation.authorize.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(billingTeams.getSummary).mock.invocationCallOrder[0]);

  const refusedOperation = operationFixture();
  const failure = new Error("operation admission unavailable");
  refusedOperation.authorize.mockRejectedValue(failure);
  await expect(call(billingRouter.getTeamBilling, { params: { teamId: "team-fixture" } }, { context: { billingTeams, operation: refusedOperation } })).rejects.toBe(failure);
  expect(billingTeams.getSummary).toHaveBeenCalledOnce();
});

function operationFixture() {
  return {
    authorize: vi.fn<OperationContext["authorize"]>().mockResolvedValue(null),
    getLocale: vi.fn<OperationContext["getLocale"]>().mockResolvedValue(DEFAULT_LOCALE),
    getAnalyticsAttribution: vi.fn<OperationContext["getAnalyticsAttribution"]>().mockResolvedValue({ sourceSurface: "system", contextId: null }),
  } satisfies OperationContext;
}
