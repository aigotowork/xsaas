import { createTestAdminBillingDependencies } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Verify staff wrappers preserve exact command identity, scope and live actor boundaries. */
import { beforeEach, expect, test, vi } from "vitest";
import type { BillingGrantInput } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";
vi.mock("server-only", () => ({}));

const ports = vi.hoisted(() => ({
  admin: vi.fn(),
  target: vi.fn(),
  workspace: vi.fn(),
  preview: vi.fn(),
  grant: vi.fn(),
  revoke: vi.fn(),
  retry: vi.fn(),
  adjust: vi.fn(),
}));
vi.mock("./workspaces", () => ({
  requireAdminBillingTarget: ports.target,
  readBillingWorkspaceHeader: ports.workspace,
}));
vi.mock("@xsaas/saas-server/modules/billing/fulfillment/index.ts", () => ({
  previewGrant: ports.preview,
  grantPackage: ports.grant,
  revokeGrant: ports.revoke,
  retryFulfillment: ports.retry,
}));
vi.mock("@xsaas/saas-server/modules/billing/ledger/index.ts", () => ({
  createBillingLedger: () => ({ adjustCredits: ports.adjust }),
}));
import { executeAdminBillingGrant, previewAdminBillingGrant, adjustAdminBillingCredits, retryAdminBillingFulfillment, revokeAdminBillingGrant } from "./mutations";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

const input: BillingGrantInput = {
  target: { workspaceId: "space-1" },
  packageRef: { id: "bonus", revision: 2 },
  startsAt: 1000,
  expiresAt: 2000,
  requestKey: "same-intent",
  reason: "support correction",
};

beforeEach(() => {
  vi.resetAllMocks();
  ports.admin.mockResolvedValue({ actorId: "staff-current" });
  ports.target.mockResolvedValue(input.target);
  ports.preview.mockReturnValue({ effects: [] });
  ports.grant.mockResolvedValue({ fulfillments: [] });
});

test("preview and execute delegate the exact same fixed parameters and server actor", async () => {
  await previewAdminBillingGrant({ dependencies, input: input });
  await executeAdminBillingGrant({ dependencies, input: input });
  expect(ports.preview).toHaveBeenCalledWith({
    ...input,
    actorId: "staff-current",
    runtime: dependencies.runtime,
  });
  expect(ports.grant).toHaveBeenCalledWith({
    ...input,
    actorId: "staff-current",
    runtime: dependencies.runtime,
  });
});

test("a refused resource scope reaches neither preview nor effect", async () => {
  ports.target.mockRejectedValue(new Error("resource_not_found"));
  await expect(previewAdminBillingGrant({ dependencies, input: input })).rejects.toThrow(
    "resource_not_found",
  );
  await expect(executeAdminBillingGrant({ dependencies, input: input })).rejects.toThrow(
    "resource_not_found",
  );
  expect(ports.preview).not.toHaveBeenCalled();
  expect(ports.grant).not.toHaveBeenCalled();
});

test("adjustment derives wallet units and exposes the stable ledger refusal code", async () => {
  const wallet = getCatalogRegistry().document.wallets.find(
    (entry) => entry.scope.kind === "workspace",
  );
  expect(wallet).toBeDefined();
  if (!wallet) {
    throw new Error("Expected a workspace wallet fixture");
  }
  ports.adjust.mockResolvedValue({ ok: false, code: "insufficient_balance" });
  await expect(
    adjustAdminBillingCredits({ dependencies, input: {
      target: input.target,
      wallet: { id: wallet.id, revision: wallet.revision },
      amount: -1,
      expiresAt: null,
      requestKey: input.requestKey,
      reason: input.reason,
    } }),
  ).rejects.toMatchObject({ code: "billing_insufficient_balance" });
  expect(ports.adjust).toHaveBeenCalledWith(
    expect.objectContaining({
      unit: wallet.unit.id,
      actor: { kind: "user", id: "staff-current" },
      requestKey: input.requestKey,
    }),
  );
});

test("original fulfillment retry verifies workspace before recovery", async () => {
  ports.workspace.mockRejectedValue(new Error("workspace_not_found"));
  await expect(
    retryAdminBillingFulfillment({ dependencies, input: {
      workspaceId: "other-space",
      fulfillmentId: "original-1",
      requestKey: "recover-1",
      reason: "fixed configuration",
    } }),
  ).rejects.toThrow("workspace_not_found");
  expect(ports.retry).not.toHaveBeenCalled();
});

test.each([
  {
    name: "preview",
    port: ports.preview,
    invoke: () => previewAdminBillingGrant({ dependencies, input: input }),
  },
  {
    name: "grant",
    port: ports.grant,
    invoke: () => executeAdminBillingGrant({ dependencies, input: input }),
  },
  {
    name: "revoke",
    port: ports.revoke,
    invoke: () =>
      revokeAdminBillingGrant({ dependencies, input: {
        target: input.target,
        grantId: "grant-1",
        reason: input.reason,
        requestKey: input.requestKey,
      } }),
  },
  {
    name: "retry",
    port: ports.retry,
    invoke: () =>
      retryAdminBillingFulfillment({ dependencies, input: {
        workspaceId: input.target.workspaceId,
        fulfillmentId: "fulfillment-1",
        reason: input.reason,
        requestKey: input.requestKey,
      } }),
  },
])(
  "localizes $name domain refusals without changing their machine code or cause",
  async ({ name, port, invoke }) => {
    const original = new ActionError(
      "billing_request_conflict",
      "internal_parameter_mismatch",
    );
    if (name === "preview") {
      port.mockImplementation(() => {
        throw original;
      });
    } else {
      port.mockRejectedValue(original);
    }
    await expect(invoke()).rejects.toMatchObject({
      code: original.code,
      messageKey: "Client.Admin.Billing.failure",
      cause: original,
    });
  },
);

test("retains unexpected failures for safe-action's internal-error handling", async () => {
  const original = new Error("storage unavailable");
  ports.grant.mockRejectedValue(original);
  await expect(executeAdminBillingGrant({ dependencies, input: input })).rejects.toBe(original);
});

const dependencies = createTestAdminBillingDependencies({ requireAdmin: ports.admin });
