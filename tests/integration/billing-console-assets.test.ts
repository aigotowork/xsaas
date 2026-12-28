import { createTestBillingLedger } from "@xsaas/app/tests/fixtures/billing-ledger.ts";
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Real D1 evidence for customer lookup, explicit asset scope, allocation lineage and operation cursors. */
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { describe, expect, test } from "vitest";
import { teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { BillingCommand, LedgerResult, SourceGrantEffect } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import { getAdminOperation, listAdminOperations } from "@xsaas/saas-server/modules/billing/queries/operations/service.ts";
import { listOperationAllocations } from "@xsaas/saas-server/modules/billing/queries/allocations/service.ts";
import { findAssetWorkspaces, getCurrentAssets, listAssetGrants } from "@xsaas/saas-server/modules/billing/queries/assets/service.ts";
import { operationsHref, parseOperationQuery } from "@xsaas/saas-server/modules/administration/billing/console/assets-navigation.ts";

const NOW = Date.UTC(2026, 9, 10);
const DAY_MS = 86_400_000;
const registry = getCatalogRegistry();
const meter = registry.document.meters[0];
const wallet = registry.document.wallets[0];
const packageRef = registry.document.packages[0];
const runtime = { database: env.D1_DB, registry, now: NOW };

describe("billing console assets on D1", () => {
  test("scope selects workspace-only, all resources and exact target before paging", async () => {
    const workspaceId = crypto.randomUUID();
    const root = fixture({ target: { workspaceId } });
    const resource = fixture({ target: { workspaceId, resource: { kind: "project", id: "one" } } });
    const other = fixture({ target: { workspaceId: crypto.randomUUID() } });
    const rootOperation = await reserve(root);
    const resourceOperation = await reserve(resource);
    await reserve(other);
    const only = await listAdminOperations({ input: { scope: { kind: "workspace", workspaceId, includeResources: false } }, runtime: createTestBillingRuntime(runtime) });
    expect(only.items.map((row) => row.operationId)).toEqual([rootOperation.operationId]);
    const first = await listAdminOperations({ input: { scope: { kind: "workspace", workspaceId, includeResources: true }, page: { limit: 1 } }, runtime: createTestBillingRuntime(runtime) });
    expect(first.nextCursor).not.toBeNull();
    const second = await listAdminOperations({ input: { scope: first.scope, page: { limit: 1, cursor: first.nextCursor! } }, runtime: createTestBillingRuntime(runtime) });
    expect(new Set([...first.items, ...second.items].map((row) => row.operationId))).toEqual(new Set([rootOperation.operationId, resourceOperation.operationId]));
    await expect(listAdminOperations({ input: { scope: { kind: "target", target: root.command.target }, page: { cursor: first.nextCursor! } }, runtime: createTestBillingRuntime(runtime) })).rejects.toThrow("invalid_billing_cursor");
    expect(await getAdminOperation({ input: { scope: { kind: "target", target: root.command.target }, operationId: resourceOperation.operationId }, runtime: createTestBillingRuntime(runtime) })).toBeNull();
    expect((await getAdminOperation({ input: { scope: { kind: "target", target: resource.command.target }, operationId: resourceOperation.operationId }, runtime: createTestBillingRuntime(runtime) }))?.operation.target).toEqual(resource.command.target);
  });

  test("all filters bind the full population and cursor, and exact ID crosses the default window", async () => {
    const f = fixture({ target: { workspaceId: crypto.randomUUID() } });
    const first = await reserve(f);
    const second = await reserve({ ...f, command: { ...f.command, requestKey: "second" } });
    value(await f.ledger.markStarted({ ...f.command, requestKey: "started", operationId: second.operationId, evidence: "durable execution" }));
    const input = { scope: { kind: "target" as const, target: f.command.target }, state: "started" as const,
      businessOperation: "console-test", correlationId: f.command.correlationId, meterRef: { id: meter.id, revision: meter.revision }, timeField: "updatedAt" as const };
    expect((await listAdminOperations({ input, runtime: createTestBillingRuntime(runtime) })).items.map((row) => row.operationId)).toEqual([second.operationId]);
    expect((await listAdminOperations({ input: { ...input, correlationId: "not-the-record" }, runtime: createTestBillingRuntime(runtime) })).items).toEqual([]);
    const page = await listAdminOperations({ input: { scope: input.scope, page: { limit: 1 } }, runtime: createTestBillingRuntime(runtime) });
    const urlInput = { scope: input.scope, timeField: "createdAt" as const, page: { limit: 1, cursor: page.nextCursor! } };
    const roundTrip = parseOperationQuery(Object.fromEntries(new URL(operationsHref({ input: urlInput }), "https://console.invalid").searchParams));
    expect(roundTrip.scope.kind).toBe("target");
    const continued = await listAdminOperations({ input: roundTrip, runtime: createTestBillingRuntime(runtime) });
    expect(continued.items).toHaveLength(1);
    expect(continued.items[0].operationId).not.toBe(page.items[0].operationId);
    await expect(listAdminOperations({ input: { ...input, page: { cursor: page.nextCursor! } }, runtime: createTestBillingRuntime(runtime) })).rejects.toThrow("invalid_billing_cursor");
    const old = fixture({ target: f.command.target, now: NOW - 45 * DAY_MS });
    const oldOperation = await reserve(old);
    const current = await listAdminOperations({ input: { scope: input.scope }, runtime: createTestBillingRuntime(runtime) });
    expect(current.items.map((row) => row.operationId)).not.toContain(oldOperation.operationId);
    expect((await listAdminOperations({ input: { scope: input.scope, operationId: oldOperation.operationId }, runtime: createTestBillingRuntime(runtime) })).items[0]?.operationId).toBe(oldOperation.operationId);
    expect((await getAdminOperation({ input: { scope: input.scope, operationId: first.operationId }, runtime: createTestBillingRuntime(runtime) }))?.operation.actualUsage).toBeNull();
  });

  test("allocation pages retain reservation and actual debit with bucket → grant → source and no multiplied sums", async () => {
    const f = fixture({ target: { workspaceId: crypto.randomUUID() } });
    await issue({ f, key: "a", amount: 4 });
    await issue({ f, key: "b", amount: 6 });
    const charge = { kind: "credit" as const, definition: { id: wallet.id, revision: wallet.revision }, unit: wallet.unit.id, amount: 8 };
    const operation = value(await f.ledger.reserve({ ...f.command, businessOperation: "console-test", meter, upperBound: 8, charges: [charge] }));
    value(await f.ledger.commit({ ...f.command, requestKey: "settle", operationId: operation.operationId, actualUsage: 3, charges: [{ ...charge, amount: 3 }], evidence: "three completed" }));
    const input = { scope: { kind: "target" as const, target: f.command.target }, operationId: operation.operationId, page: { limit: 1 } };
    const first = await listOperationAllocations({ input, runtime: createTestBillingRuntime(runtime) });
    expect(first.nextCursor).not.toBeNull();
    const second = await listOperationAllocations({ input: { ...input, page: { ...input.page, cursor: first.nextCursor! } }, runtime: createTestBillingRuntime(runtime) });
    const allocations = [...first.items, ...second.items];
    expect(allocations.reduce((sum, row) => sum + row.amount, 0)).toBe(8);
    expect(allocations.reduce((sum, row) => sum + row.consumed, 0)).toBe(3);
    for (const row of allocations) {
      expect(row.bucket.grantId).toBe(row.grant.grantId);
      expect(row.grant.sourceKind).toBe("manual");
      expect(row.grant.sourceId).toBe(row.grant.sourceKey);
      expect(row.bucket.held).toBe(0);
    }
    await expect(listOperationAllocations({ input: { ...input, operationId: "different", page: { cursor: first.nextCursor! } }, runtime: createTestBillingRuntime(runtime) })).rejects.toThrow("invalid_billing_cursor");
    expect((await listOperationAllocations({ input: { ...input, scope: { kind: "target", target: { workspaceId: "foreign" } } }, runtime: createTestBillingRuntime(runtime) })).items).toEqual([]);
  });

  test("customer search covers owner/billing/member email, ID, name and slug with kind and stable timestamp cursor", async () => {
    const db = drizzle(env.D1_DB);
    const token = crypto.randomUUID();
    const [owner] = await db.insert(userTable).values({ email: `${token}%owner@example.invalid` }).returning();
    const [personal] = await db.insert(teamTable).values({ name: `${token}-personal`, slug: `${token}-p`, personalOwnerId: owner.id }).returning();
    const [shared] = await db.insert(teamTable).values({ name: `${token}-shared`, slug: `${token}-s`, billingEmail: `${token}-billing@example.invalid` }).returning();
    await db.insert(teamMembershipTable).values({ teamId: shared.id, userId: owner.id, roleId: "owner" });
    for (const search of [owner.email!, token, shared.id, shared.name, shared.slug, shared.billingEmail!]) {
      const page = await findAssetWorkspaces({ input: { search }, runtime: createTestBillingRuntime(runtime) });
      expect(page.items.map((row) => row.id)).toContain(shared.id);
      expect(new Set(page.items.map((row) => row.id)).size).toBe(page.items.length);
    }
    expect((await findAssetWorkspaces({ input: { search: token, kind: "personal" }, runtime: createTestBillingRuntime(runtime) })).items.map((row) => row.id)).toEqual([personal.id]);
    const first = await findAssetWorkspaces({ input: { search: token, page: { limit: 1 } }, runtime: createTestBillingRuntime(runtime) });
    const second = await findAssetWorkspaces({ input: { search: token, page: { limit: 1, cursor: first.nextCursor! } }, runtime: createTestBillingRuntime(runtime) });
    expect(new Set([...first.items, ...second.items].map((row) => row.id))).toEqual(new Set([personal.id, shared.id]));
    await expect(findAssetWorkspaces({ input: { search: token, kind: "shared", page: { cursor: first.nextCursor! } }, runtime: createTestBillingRuntime(runtime) })).rejects.toThrow("invalid_billing_cursor");
  });

  test("current assets include virtual legacy sources and authoritative expiry while resource lists remain stored facts", async () => {
    const db = drizzle(env.D1_DB);
    const [team] = await db.insert(teamTable).values({ name: "assets-fixture", slug: crypto.randomUUID() }).returning();
    const f = fixture({ target: { workspaceId: team.id } });
    await issue({ f, key: "expired", amount: 8, expiresAt: NOW - 1 });
    await issue({ f, key: "current", amount: 5 });
    const assets = await getCurrentAssets({ target: f.command.target, runtime: createTestBillingRuntime(runtime) });
    expect(assets.summary.grants.length).toBeGreaterThan(assets.persistedSources.length);
    expect(assets.persistedSources).toHaveLength(2);
    expect(assets.balances.find((row) => row.definition.id === wallet.id)?.available).toBe(5);
    const sources = await listAssetGrants({ input: { scope: { kind: "workspace", workspaceId: team.id, includeResources: true } }, runtime: createTestBillingRuntime(runtime) });
    expect(sources.coverage.basis).toBe("stored_facts");
    expect(sources.items).toHaveLength(2);
  });

  test("platform state investigation uses an indexed range plan", async () => {
    const plans = await env.D1_DB.prepare('EXPLAIN QUERY PLAN SELECT * FROM billing_operation WHERE state = ? AND "updatedAt" >= ? AND "updatedAt" < ? ORDER BY "updatedAt" DESC, "operationId" DESC LIMIT ?')
      .bind("started", NOW - DAY_MS, NOW + 1, 26).all<{ detail: string }>();
    expect(plans.results.some((row) => /SEARCH billing_operation USING INDEX/.test(row.detail))).toBe(true);
    expect(plans.results.some((row) => /SCAN billing_operation/.test(row.detail))).toBe(false);
    const sources = await env.D1_DB.prepare('EXPLAIN QUERY PLAN SELECT * FROM billing_grant WHERE "workspaceId" = ? AND "createdAt" >= ? AND "createdAt" < ? ORDER BY "createdAt" DESC, "grantId" DESC LIMIT ?')
      .bind("workspace", NOW - DAY_MS, NOW + 1, 26).all<{ detail: string }>();
    expect(sources.results.some((row) => /SEARCH billing_grant USING INDEX/.test(row.detail))).toBe(true);
    expect(sources.results.some((row) => /SCAN billing_grant/.test(row.detail))).toBe(false);
  });
});

function fixture({ target, now = NOW }: { target: BillingTarget; now?: number }) {
  const command: BillingCommand = { target, requestKey: crypto.randomUUID(), actor: { kind: "system", id: "console-test" }, reason: "console test", correlationId: crypto.randomUUID() };
  return { command, ledger: createTestBillingLedger({ database: env.D1_DB, now: () => now }) };
}

async function reserve(f: ReturnType<typeof fixture>) {
  return value(await f.ledger.reserve({ ...f.command, businessOperation: "console-test", meter, upperBound: 0, charges: [] }));
}

async function issue({ f, key, amount, expiresAt = null }: { f: ReturnType<typeof fixture>; key: string; amount: number; expiresAt?: number | null }) {
  const effect: SourceGrantEffect = { effectId: "credits", packageRef, kind: "credit", definition: wallet, unit: wallet.unit.id,
    amount, mode: "add", startsAt: NOW - DAY_MS, expiresAt };
  value(await f.ledger.grantSource({ ...f.command, requestKey: key, sourceKey: key, sourceKind: "manual", sourceId: key, effects: [effect] }));
}

function value<T>(result: LedgerResult<T>): T {
  if (!result.ok) {
    throw new Error(result.code);
  }
  return result.value;
}
