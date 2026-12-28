import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Verify disabled collection retains authorized local assets and safe source provenance. */
import { beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ authorize: vi.fn(), summary: vi.fn(), balances: vi.fn(), operations: vi.fn(), operation: vi.fn(),
  events: vi.fn(), purchases: vi.fn(), fulfillments: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../entitlements/service", () => ({ getSummaryWithSources: mocks.summary }));
vi.mock("../ledger/index", () => ({ createBillingLedger: () => ({ getBalanceSummary: mocks.balances, listOperations: mocks.operations,
  getOperation: mocks.operation, listEvents: mocks.events }) }));
vi.mock("../commerce/service", () => ({ listPurchases: mocks.purchases }));
vi.mock("../fulfillment/service", () => ({ listFulfillments: mocks.fulfillments }));

import { getBillingSummary, listBillingUsage, getBillingOperation, listBillingEvents, listBillingPurchases, listBillingFulfillments } from "./service";
import { PROMOTION_SYSTEM_ACTOR_ID } from "../fulfillment/contracts";

const dependencies = { runtime: createTestBillingRuntime(), access: { authorize: mocks.authorize, isBearer: () => false } };
const TARGET = { workspaceId: "original-workspace" };
const REF = { id: "reward", revision: 1 };
const GRANT = { id: "grant", packageRef: REF, entitlementRef: REF, kind: "credit_grant", amount: 10,
  startsAt: 1, expiresAt: 10, status: "active", sourceId: "private-reward", target: TARGET, effectId: "private-effect", revokedAt: null };
const OPERATION = { operationId: "operation", target: TARGET, requestKey: "private-request", businessOperation: "task", meter: REF,
  upperBound: 1, actualUsage: 1, charges: [], settledCharges: [], state: "committed", createdAt: 1, updatedAt: 2,
  evidence: "private-evidence", correlationId: "private-correlation", initiatingActor: { kind: "user", id: "private-user" } };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authorize.mockResolvedValue({ target: TARGET });
  mocks.summary.mockResolvedValue({ summary: { target: TARGET, entitlements: [], grants: [GRANT] },
    persistedSources: [{ grantId: GRANT.id, sourceKind: "promotion" }] });
  mocks.balances.mockResolvedValue([{ kind: "credit", definition: REF, unit: "credit", available: 10, held: 0, consumed: 0, nextExpiry: 10 }]);
  mocks.operations.mockResolvedValue({ items: [OPERATION], nextCursor: null });
  mocks.operation.mockResolvedValue(OPERATION);
  mocks.events.mockResolvedValue({ items: [{ eventId: "event", type: "credits.granted", operationId: null, grantId: GRANT.id,
    change: { kind: "grant", action: "issued", definition: REF, unit: "credit", amount: 10 }, occurredAt: 1, createdAt: 1,
    actor: { kind: "system", id: PROMOTION_SYSTEM_ACTOR_ID }, sourceId: "private-reward", sourceKey: "private-source-key",
    reason: "private-reason", correlationId: "private-correlation", requestKey: "private-request" }], nextCursor: null });
  mocks.purchases.mockResolvedValue({ items: [{ id: "purchase" }], nextCursor: null });
  mocks.fulfillments.mockResolvedValue({ items: [{ id: "fulfillment", status: "succeeded", sourceId: "private-reward", attempts: ["private-attempt"],
    effect: { sourceKind: "promotion", packageRef: REF, startsAt: 1, expiresAt: 10, actorId: "private-actor", reason: "private-reason" } }], nextCursor: null });
});

test("collection disabled summary preserves actual grant, balances and safe promotion source", async () => {
  const summary = await getBillingSummary({ ...dependencies, enabled: false, target: TARGET });
  expect(summary.enabled).toBe(false);
  expect(summary.balances[0].available).toBe(10);
  expect(summary.grants).toEqual([{ id: GRANT.id, packageRef: REF, entitlementRef: REF, kind: GRANT.kind,
    amount: GRANT.amount, startsAt: 1, expiresAt: 10, status: "active", sourceKind: "promotion" }]);
  expect(mocks.summary).toHaveBeenCalledTimes(1);
  expect(mocks.authorize).toHaveBeenCalledWith(expect.objectContaining({ target: TARGET, intent: "read" }));
});

test("all local history readers remain populated and strip internal execution/source details", async () => {
  const usage = await listBillingUsage({ ...dependencies, target: TARGET });
  const operation = await getBillingOperation({ ...dependencies, target: TARGET, operationId: OPERATION.operationId });
  const events = await listBillingEvents({ ...dependencies, target: TARGET });
  const purchases = await listBillingPurchases({ ...dependencies, target: TARGET });
  const fulfillments = await listBillingFulfillments({ ...dependencies, target: TARGET });
  expect(usage.items).toHaveLength(1);
  expect(operation).toEqual(usage.items[0]);
  expect(purchases.items).toHaveLength(1);
  expect(events.items[0].sourceKind).toBe("promotion");
  expect(fulfillments.items[0]).toEqual({ id: "fulfillment", status: "succeeded", packageRef: REF,
    startsAt: 1, expiresAt: 10, sourceKind: "promotion" });
  expect(JSON.stringify({ usage, operation, events, fulfillments })).not.toContain("private-");
  expect(mocks.authorize).toHaveBeenCalledTimes(5);
});

test("disabled collection still refuses unauthorized reads before touching local stores", async () => {
  mocks.authorize.mockRejectedValue(new Error("permission_denied"));
  await expect(getBillingSummary({ ...dependencies, enabled: false, target: TARGET })).rejects.toThrow("permission_denied");
  await expect(listBillingUsage({ ...dependencies, target: TARGET })).rejects.toThrow("permission_denied");
  await expect(getBillingOperation({ ...dependencies, target: TARGET, operationId: "operation" })).rejects.toThrow("permission_denied");
  await expect(listBillingEvents({ ...dependencies, target: TARGET })).rejects.toThrow("permission_denied");
  await expect(listBillingPurchases({ ...dependencies, target: TARGET })).rejects.toThrow("permission_denied");
  await expect(listBillingFulfillments({ ...dependencies, target: TARGET })).rejects.toThrow("permission_denied");
  for (const read of [mocks.summary, mocks.balances, mocks.operations, mocks.operation, mocks.events, mocks.purchases, mocks.fulfillments]) {
    expect(read).not.toHaveBeenCalled();
  }
});
