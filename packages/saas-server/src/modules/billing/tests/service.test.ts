/** @aiPurpose Prove caller authority and provider substitution through the native Billing contracts. */
import { expect, test, vi } from "vitest";
import { createBillingAdapters, createBillingService, createBillingTeamReader } from "../index";
import type { BillingAccess } from "../ports";
import type { BillingLedgerRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
vi.mock("server-only", () => ({}));

function fixture({ access }: { access: BillingAccess }) {
  const withSession = vi.fn(() => { throw new Error("database_must_not_be_opened"); });
  const runtime = createTestBillingRuntime({ database: { withSession } as unknown as D1Database });
  const createProvider = vi.fn(runtime.checkout.createProvider);
  runtime.checkout.createProvider = createProvider;
  const service = createBillingService({
    runtime, access,
    adapters: createBillingAdapters({ resources: [], capacities: [], meters: [] }),
    enabled: true, returnUrl: "https://application.invalid/billing/history",
  });
  return { service, withSession, createProvider };
}

test("replacement authority refuses customer reads and checkout before stores or provider construction", async () => {
  const authorize = vi.fn().mockRejectedValue(new Error("authority_denied"));
  const f = fixture({ access: { authorize, isBearer: () => false } });
  const target = { workspaceId: "original-target" };
  await expect(f.service.customer.entitlements.getSummary({ target })).rejects.toThrow("authority_denied");
  await expect(f.service.customer.commerce.startCheckout({ target, productRef: { id: "product", revision: 1 }, quantity: 1, requestKey: "original-request" })).rejects.toThrow("authority_denied");
  expect(authorize.mock.calls).toEqual([[{ target, intent: "read" }], [{ target, intent: "purchase" }]]);
  expect(f.withSession).not.toHaveBeenCalled();
  expect(f.createProvider).not.toHaveBeenCalled();
});

test("trusted usage refuses bearer execution and leaves the durable reservation untouched", async () => {
  const authorize = vi.fn();
  const f = fixture({ access: { authorize, isBearer: () => true } });
  const result = await f.service.usage.reserve({ target: { workspaceId: "original-target" }, meter: { id: "meter", revision: 1 },
    actor: { kind: "system", id: "executor" }, reason: "recorded execution", correlationId: "execution", requestKey: "reserve", businessOperation: "operation", upperBound: 1 });
  expect(result).toEqual({ ok: false, code: "permission_denied" });
  expect(await f.service.usage.getOperation({ target: { workspaceId: "original-target" }, operationId: "operation" })).toBeNull();
  expect(f.withSession).not.toHaveBeenCalled();
  expect(authorize).not.toHaveBeenCalled();
});

test("capacity admission uses the authorized canonical target and refuses an unregistered collector", async () => {
  const authorize = vi.fn().mockResolvedValue({ target: { workspaceId: "canonical-target" }, actor: { kind: "user", id: "initiator" } });
  const f = fixture({ access: { authorize, isBearer: () => false } });
  expect(await f.service.customer.entitlements.admitCapacity({ target: { workspaceId: "requested-target" }, entitlementRef: { id: "capacity", revision: 1 }, requestKey: "create" }))
    .toEqual({ admitted: false, evidence: "capacity_adapter_missing" });
  expect(f.withSession).not.toHaveBeenCalled();
  expect(f.createProvider).not.toHaveBeenCalled();
});

test("the subscription mirror uses the supplied live authority and original team before reading", async () => {
  const authorize = vi.fn().mockResolvedValue(undefined);
  const readSubscription = vi.fn().mockResolvedValue({ planId: "local-plan", plan: { name: "Local plan" }, status: "active",
    interval: "month", addons: { seats: 2 }, planExpiresAt: new Date(1_800_000_000_000), cancelAtPeriodEnd: true, needsPaymentAction: false });
  const reader = createBillingTeamReader({ authorize, readSubscription });
  expect(await reader.getSummary({ teamId: "original-team" })).toEqual({ planId: "local-plan", planName: "Local plan", status: "active",
    interval: "month", addons: { seats: 2 }, planExpiresAt: new Date(1_800_000_000_000).toISOString(), cancelAtPeriodEnd: true, needsPaymentAction: false });
  expect(authorize).toHaveBeenCalledWith({ teamId: "original-team" });
  expect(readSubscription).toHaveBeenCalledWith({ teamId: "original-team" });
  readSubscription.mockClear();
  authorize.mockRejectedValueOnce(new Error("live_authority_denied"));
  await expect(reader.getSummary({ teamId: "original-team" })).rejects.toThrow("live_authority_denied");
  expect(readSubscription).not.toHaveBeenCalled();
});

test("runtime overrides retain their receiver and arguments while copied capabilities stay lazy", async () => {
  const withSession = vi.fn(() => { throw new Error("database_must_not_be_opened"); });
  const selector = { target: { workspaceId: "original-target" }, operationId: "original-operation" };
  const ledger: Partial<BillingLedgerRepo> = {
    async readOperation(input) {
      expect(this).toBe(ledger);
      expect(input).toBe(selector);
      return null;
    },
    getBookmark() {
      expect(this).toBe(ledger);
      return "override-bookmark";
    },
  };
  const runtime = createTestBillingRuntime({ database: { withSession } as unknown as D1Database, repo: { ledger } });
  const copied = createTestBillingRuntime({ ...runtime });
  const defaultRead = copied.repo.fulfillment.get;
  expect(typeof defaultRead).toBe("function");
  expect(copied.repo.ledger.getBookmark()).toBe("override-bookmark");
  expect(await copied.repo.ledger.readOperation(selector)).toBeNull();
  expect(withSession).not.toHaveBeenCalled();
});
