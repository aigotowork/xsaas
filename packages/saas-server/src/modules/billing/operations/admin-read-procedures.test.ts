/** @aiPurpose Verify finance admission, exact query delegation and the real RPC payload codec. */
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import { call } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { adminFinanceReadsContract, type AdminFinanceReadInputs, type AdminFinanceReadOutputs } from "@xsaas/saas-server/contracts/browser/admin-finance-reads.ts";
import { emptyFulfillmentCounts } from "@xsaas/saas-server/modules/billing/commerce/fulfillment-summary.ts";
import type { AdminFinanceReadCapabilities } from "@xsaas/saas-server/modules/billing/schemas/admin-read-views.ts";
import { createOperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { adminFinanceReadsRouter } from "./admin-read-procedures";

vi.mock("server-only", () => ({}));

test("refused staff admission cannot reach financial data or current-asset recovery", async () => {
  const context = contextFixture();
  const failure = new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
  context.operation.authorize.mockRejectedValue(failure);
  await expect(call(adminFinanceReadsRouter.readConsolePurchase, { purchaseId: "purchase", scope: { kind: "platform" } }, { context })).rejects.toBe(failure);
  await expect(call(adminFinanceReadsRouter.readCurrentAssets, { workspaceId: "workspace" }, { context })).rejects.toBe(failure);
  await expect(call(adminFinanceReadsRouter.getAdminTeamBillingRisk, { teamId: "workspace" }, { context })).rejects.toBe(failure);
  expect(context.financeReads.readConsolePurchase).not.toHaveBeenCalled();
  expect(context.financeReads.readCurrentAssets).not.toHaveBeenCalled();
  expect(context.financeReads.getAdminTeamBillingRisk).not.toHaveBeenCalled();
});

test("a new invocation rechecks live staff authority instead of reusing earlier admission", async () => {
  const fixture = contextFixture();
  fixture.financeReads.readConsolePurchase.mockResolvedValue(null);
  const authorizeAdmin = vi.fn(async () => ({ userId: "staff" }));
  const policy = adminFinanceReadsContract.readConsolePurchase["~orpc"].meta;
  const input: AdminFinanceReadInputs["readConsolePurchase"] = { purchaseId: "purchase", scope: { kind: "platform" } };
  const admitted = { ...fixture, operation: createOperationContext({ policy, clientIp: null, authorizeAdmin }) };
  expect(await call(adminFinanceReadsRouter.readConsolePurchase, input, { context: admitted })).toBeNull();
  authorizeAdmin.mockRejectedValue(new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" }));
  const demoted = { ...fixture, operation: createOperationContext({ policy, clientIp: null, authorizeAdmin }) };
  await expect(call(adminFinanceReadsRouter.readConsolePurchase, input, { context: demoted })).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(authorizeAdmin).toHaveBeenCalledTimes(2);
  expect(fixture.financeReads.readConsolePurchase).toHaveBeenCalledExactlyOnceWith(input);
});

test("operation details preserve target identity and three independent evidence cursors", async () => {
  const context = contextFixture();
  context.financeReads.readConsoleOperation.mockResolvedValue(null);
  const input: AdminFinanceReadInputs["readConsoleOperation"] = {
    input: { scope: { kind: "target", target: { workspaceId: "workspace", resource: { kind: "project", id: "project" } } }, operationId: "original-operation" },
    allocationsCursor: "allocation-page", eventsCursor: "event-page", ledgerCursor: "ledger-page",
  };
  expect(await call(adminFinanceReadsRouter.readConsoleOperation, input, { context })).toBeNull();
  expect(context.financeReads.readConsoleOperation).toHaveBeenCalledExactlyOnceWith(input);
  expect(context.operation.authorize).toHaveBeenCalledOnce();
});

test("an oversized query never reaches its service and a missing record remains null", async () => {
  const context = contextFixture();
  context.financeReads.readConsolePurchase.mockResolvedValue(null);
  await expect(call(adminFinanceReadsRouter.readConsolePurchases, { scope: { kind: "platform" }, page: { limit: Number.MAX_SAFE_INTEGER } }, { context })).rejects.toBeDefined();
  expect(context.financeReads.readConsolePurchases).not.toHaveBeenCalled();
  expect(await call(adminFinanceReadsRouter.readConsolePurchase, { purchaseId: "absent", scope: { kind: "platform" } }, { context })).toBeNull();
});

test("native read failures propagate without being converted into empty financial facts", async () => {
  const context = contextFixture();
  const failure = new ActionError("NOT_FOUND", { key: "Client.Errors.notAuthorized" });
  context.financeReads.readBillingHistory.mockRejectedValue(failure);
  await expect(call(adminFinanceReadsRouter.readBillingHistory, { workspaceId: "absent", input: { view: "events" } }, { context })).rejects.toBe(failure);
});

test("the real header output schema rejects accidental private fields from a capability", async () => {
  const context = contextFixture();
  const unsafe = { id: "workspace", name: "Workspace", slug: "workspace", providerSecret: "private-provider-token" };
  context.financeReads.readBillingWorkspaceHeader.mockResolvedValue(unsafe);
  await expect(call(adminFinanceReadsRouter.readBillingWorkspaceHeader, { workspaceId: unsafe.id }, { context })).rejects.toBeDefined();
});

test("a native purchase survives the real RPC codec with exact minor units, revision, time and optional fields", async () => {
  const context = contextFixture();
  const purchase = purchaseFixture();
  context.financeReads.readConsolePurchase.mockResolvedValue(purchase);
  const handler = new RPCHandler(adminFinanceReadsRouter);
  const client: ContractRouterClient<typeof adminFinanceReadsContract> = createORPCClient(new RPCLink({
    url: "https://finance-rpc.example.test/rpc", method: "POST",
    async fetch(input, init) {
      const result = await handler.handle(new Request(input, init), { prefix: "/rpc", context });
      expect(result.matched).toBe(true);
      return result.response ?? new Response(null, { status: 404 });
    },
  }));
  const result = await client.readConsolePurchase({ purchaseId: purchase.purchase.id, scope: { kind: "platform" } });
  expect(result).toEqual(purchase);
  expect(result?.purchase.binding.verifiedPrice.amountMinor).toBe(purchase.purchase.binding.verifiedPrice.amountMinor);
  expect(result?.purchase.productRef.revision).toBe(purchase.purchase.productRef.revision);
  expect(result?.purchase.createdAt).toBe(purchase.purchase.createdAt);
  expect(result).not.toHaveProperty("runtime");
});

function contextFixture() {
  return {
    operation: {
      authorize: vi.fn(async () => null), getLocale: async () => DEFAULT_LOCALE,
      getAnalyticsAttribution: async () => ({ sourceSurface: "system" as const, contextId: null }),
    },
    financeReads: {
      readCatalogCollection: vi.fn<AdminFinanceReadCapabilities["readCatalogCollection"]>(),
      readCatalogDetail: vi.fn<AdminFinanceReadCapabilities["readCatalogDetail"]>(),
      readCatalogBindings: vi.fn<AdminFinanceReadCapabilities["readCatalogBindings"]>(),
      readAdminBillingCatalog: vi.fn<AdminFinanceReadCapabilities["readAdminBillingCatalog"]>(),
      readConsolePurchases: vi.fn<AdminFinanceReadCapabilities["readConsolePurchases"]>(),
      readConsolePurchase: vi.fn<AdminFinanceReadCapabilities["readConsolePurchase"]>(),
      readConsolePaymentFacts: vi.fn<AdminFinanceReadCapabilities["readConsolePaymentFacts"]>(),
      readConsoleFulfillments: vi.fn<AdminFinanceReadCapabilities["readConsoleFulfillments"]>(),
      readConsoleFulfillment: vi.fn<AdminFinanceReadCapabilities["readConsoleFulfillment"]>(),
      readConsoleAttempts: vi.fn<AdminFinanceReadCapabilities["readConsoleAttempts"]>(),
      readConsoleSubscriptions: vi.fn<AdminFinanceReadCapabilities["readConsoleSubscriptions"]>(),
      readConsoleOperations: vi.fn<AdminFinanceReadCapabilities["readConsoleOperations"]>(),
      readConsoleOperation: vi.fn<AdminFinanceReadCapabilities["readConsoleOperation"]>(),
      readConsoleAssetGrants: vi.fn<AdminFinanceReadCapabilities["readConsoleAssetGrants"]>(),
      readAdminBillingWorkbench: vi.fn<AdminFinanceReadCapabilities["readAdminBillingWorkbench"]>(),
      readAdminBillingAudit: vi.fn<AdminFinanceReadCapabilities["readAdminBillingAudit"]>(),
      readAdminBillingReviews: vi.fn<AdminFinanceReadCapabilities["readAdminBillingReviews"]>(),
      readAdminBillingReviewObject: vi.fn<AdminFinanceReadCapabilities["readAdminBillingReviewObject"]>(),
      readAssetWorkspaces: vi.fn<AdminFinanceReadCapabilities["readAssetWorkspaces"]>(),
      readCurrentAssets: vi.fn<AdminFinanceReadCapabilities["readCurrentAssets"]>(),
      readBillingWorkspaceHeader: vi.fn<AdminFinanceReadCapabilities["readBillingWorkspaceHeader"]>(),
      readBillingHistory: vi.fn<AdminFinanceReadCapabilities["readBillingHistory"]>(),
      readBillingChoices: vi.fn<AdminFinanceReadCapabilities["readBillingChoices"]>(),
      getAdminTeamBillingRisk: vi.fn<AdminFinanceReadCapabilities["getAdminTeamBillingRisk"]>(),
    },
  };
}

function purchaseFixture(): NonNullable<AdminFinanceReadOutputs["readConsolePurchase"]> {
  return {
    purchase: {
      id: "purchase", target: { workspaceId: "workspace" }, productRef: { id: "retained-product", revision: 7 },
      binding: { provider: "stripe", accountId: "account", mode: "test", productRef: { id: "retained-product", revision: 7 }, productId: "provider-product", priceId: "provider-price", verifiedPrice: { amountMinor: 1999, currency: "eur", interval: "month" } },
      quantity: 2, actorId: "buyer", requestKey: "checkout-request", createdAt: 1_800_000_000_123,
      status: "paid", checkoutSessionId: "checkout-session", checkoutUrl: null, customerId: "customer",
      subscriptionId: null, subscriptionItemId: null, cancelAt: null, discountSnapshot: undefined,
    },
    actorEmail: "buyer@example.test", workspaceName: "Workspace", fulfillments: emptyFulfillmentCounts(), reviewRequired: false, paymentProcessingPending: true,
  };
}
