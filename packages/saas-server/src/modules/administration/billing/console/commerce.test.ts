import { createTestAdminBillingDependencies } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Prove platform identity lookups cannot read billing facts before live staff authorization. */
import { beforeEach, expect, test, vi } from "vitest";

const context = vi.hoisted(() => ({ requireAdmin: vi.fn(), lookup: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../workspaces", () => ({ requireAdminBillingTarget: vi.fn(), readBillingWorkspaceHeader: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/billing/queries/index.ts", () => ({
  listAdminPurchases: vi.fn(), getAdminPurchase: vi.fn(), listAdminPaymentFacts: vi.fn(),
  listAdminFulfillments: vi.fn(), getAdminFulfillment: vi.fn(), listAdminFulfillmentAttempts: vi.fn(),
  listAdminSubscriptions: vi.fn(), lookupBillingObject: context.lookup,
}));
import { lookupConsoleBillingObject } from "./commerce";

beforeEach(() => {
  vi.resetAllMocks();
});

test("denies platform lookup before domain IO when the staff gate refuses", async () => {
  context.requireAdmin.mockRejectedValue(new Error("forbidden"));
  await expect(lookupConsoleBillingObject({ dependencies, input: { scope: { kind: "platform" }, selector: { kind: "purchase", id: "purchase" } } })).rejects.toThrow("forbidden");
  expect(context.lookup).not.toHaveBeenCalled();
});

test("passes explicit scope and typed identity only after live authorization", async () => {
  context.requireAdmin.mockResolvedValue({ actorId: "staff" });
  context.lookup.mockResolvedValue({ items: [] });
  const input = { scope: { kind: "platform" } as const, selector: { kind: "purchase" as const, id: "purchase" } };
  await expect(lookupConsoleBillingObject({ dependencies, input: input })).resolves.toEqual({ items: [] });
  expect(context.lookup).toHaveBeenCalledWith({ input, runtime: dependencies.runtime });
});

const dependencies = createTestAdminBillingDependencies({ requireAdmin: context.requireAdmin });
