/// <reference types="@cloudflare/vitest-plugin/types" />
import { createTestBillingLedger } from "@xsaas/app/tests/fixtures/billing-ledger.ts";
import { createTestBillingService } from "@xsaas/app/tests/fixtures/billing-service.ts";
import { createBillingAccess } from "@xsaas/saas-server/composition/billing/access.ts";
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Exercise the real billing facade, live auth, safe history and manual grants on local D1. */
import { env } from "cloudflare:workers";
import { createExecutionContext } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";

const { state } = vi.hoisted(() => ({ state: { enabled: true, checkoutEnabled: true } }));
vi.mock("@xsaas/app/config/flags.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@xsaas/app/config/flags.ts")>()),
  isBillingEnabled: () => state.enabled,
}));
vi.mock("@xsaas/app/config/server.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("@xsaas/app/config/server.ts")>();
  return { ...original, getServerConfig: () => {
    const config = original.getServerConfig();
    return { ...config, switches: { ...config.switches, billingCheckout: state.checkoutEnabled } };
  } };
});

import { createPublicApplication } from "@xsaas/saas-server/composition/public.ts";
import { API_V1_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { createBillingAdapters, type BillingTarget, type BillingActor, type TrustedUsageInput } from "@xsaas/saas-server/modules/billing/index.ts";
import { runWithPrincipal, type ApiKeyPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { ApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { ensureDueGrants, getFulfillment, grantPackage } from "@xsaas/saas-server/modules/billing/fulfillment/service.ts";
import { quotaWindows } from "@xsaas/saas-server/modules/billing/fulfillment/calendar.ts";
import type { BillingUsageCollector, BillingResourceAdapter, BillingCapacityCollector } from "@xsaas/saas-server/modules/billing/access/contracts.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { billingSummarySchema, billingUsagePageSchema, billingTimelinePageSchema } from "@xsaas/saas-server/modules/api/schemas/billing-platform.schema.ts";

const { api: apiApp } = createPublicApplication();
const db = getDB();
const registry = getCatalogRegistry();
const referenceMeter = registry.document.meters.find((meter) => meter.debits.some((debit) => debit.kind === "credit") && meter.debits.some((debit) => debit.kind === "period_quota"));
const referencePackage = registry.document.packages.find((entry) => entry.effects.some((effect) => effect.kind === "period_quota") && entry.effects.some((effect) => effect.kind === "credit_grant"));

beforeEach(() => {
  state.enabled = true;
  state.checkoutEnabled = true;
});

async function seedWorkspace({ personal = false, roleId = SYSTEM_ROLES_ENUM.OWNER }: { personal?: boolean; roleId?: string } = {}) {
  const [user] = await db.insert(userTable).values({ email: `${createRandomId()}@example.com`, emailVerified: true, emailVerifiedAt: new Date() }).returning();
  const [team] = await db.insert(teamTable).values({ name: "Billing fixture", slug: createRandomId(), personalOwnerId: personal ? user.id : null }).returning();
  await db.insert(teamMembershipTable).values({ teamId: team.id, userId: user.id, roleId, isSystemRole: 1, isActive: 1 });
  return { user, team, target: { workspaceId: team.id } };
}

async function seedKey({ userId, teamId, scopes = ["billing:read"] }: { userId: string; teamId?: string; scopes?: ApiScope[] }) {
  const generated = await generateApiKey();
  await db.insert(apiKeyTable).values({ userId, teamId, scopes, name: "Billing reader", keyHash: generated.hash, keyPrefix: generated.prefix, last4: generated.last4 });
  return generated.secret;
}

function principalFor({ user, teamId, scopes = ["billing:read"] }: {
  user: Awaited<ReturnType<typeof seedWorkspace>>["user"]; teamId?: string; scopes?: ApiScope[];
}): ApiKeyPrincipal {
  return { kind: "api-key", keyId: createRandomId(), userId: user.id, user, teams: [], scopes,
    audience: teamId ? { type: "team", teamId } : { type: "personal" } };
}

async function call({ path, secret, method = "GET", body }: { path: string; secret: string; method?: string; body?: unknown }) {
  const response = await apiApp.fetch(new Request(`https://example.com${API_V1_BASE_PATH}${path}`, {
    method, headers: { authorization: `Bearer ${secret}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env, createExecutionContext());
  return { status: response.status, body: await response.json() };
}

test("machine reads enforce scope, audience, role, revocation and disabled fallback on real D1", async () => {
  const owner = await seedWorkspace({ personal: true });
  const other = await seedWorkspace();
  const member = await seedWorkspace({ roleId: SYSTEM_ROLES_ENUM.MEMBER });
  const key = await seedKey({ userId: owner.user.id, teamId: owner.team.id });
  const noScope = await seedKey({ userId: owner.user.id, scopes: ["teams:read"] });
  const memberKey = await seedKey({ userId: member.user.id, teamId: member.team.id });
  const path = `/teams/${owner.team.id}/billing/entitlements`;
  const summary = await call({ path, secret: key });
  expect(summary.status).toBe(200);
  expect(billingSummarySchema.safeParse(summary.body).success).toBe(true);
  expect((await call({ path, secret: noScope })).status).toBe(403);
  expect((await call({ path: `/teams/${other.team.id}/billing/entitlements`, secret: key })).status).toBe(403);
  expect((await call({ path: `/teams/${member.team.id}/billing/usage`, secret: memberKey })).status).toBe(403);
  expect((await call({ path: `/teams/${owner.team.id}/billing/checkout`, secret: key, method: "POST", body: {} })).status).toBe(403);
  state.enabled = false;
  const disabled = await call({ path, secret: key });
  expect(disabled).toMatchObject({ status: 200, body: { ...billingSummarySchema.parse(summary.body), enabled: false } });
  await db.update(teamMembershipTable).set({ isActive: 0 }).where(eq(teamMembershipTable.teamId, owner.team.id));
  expect((await call({ path, secret: key })).status).toBe(403);
});

test("registered resource ownership defeats a forged workspace ID and unknown resource kinds", async () => {
  const owner = await seedWorkspace();
  const other = await seedWorkspace();
  const resource: BillingResourceAdapter = { kind: "fixture-record", getWorkspaceId: async ({ resourceId }) => resourceId === "stored-record" ? owner.team.id : null };
  const capacity: BillingCapacityCollector = {
    entitlement: { id: "workspace.seats", revision: 1 }, collect: async () => 1,
    admission: { admit: async () => ({ admitted: false, evidence: "fixture_no_resource_write" }) },
  };
  const adapters = createBillingAdapters({ resources: [resource], capacities: [capacity], meters: [] });
  const principal = principalFor({ user: owner.user });
  await runWithPrincipal(principal, async () => {
    await expect(createBillingAccess({ adapters }).authorize({ target: { ...owner.target, resource: { kind: resource.kind, id: "stored-record" } }, intent: "read" })).resolves.toMatchObject({ actor: { id: owner.user.id } });
    await db.insert(teamMembershipTable).values({ teamId: other.team.id, userId: owner.user.id, roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1, isActive: 1 });
    await expect(createBillingAccess({ adapters }).authorize({ target: { ...other.target, resource: { kind: resource.kind, id: "stored-record" } }, intent: "read" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(createBillingAccess({ adapters }).authorize({ target: { ...owner.target, resource: { kind: "unknown", id: "stored-record" } }, intent: "read" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

test.skipIf(!referenceMeter || !referencePackage)("manual grant -> facade reserve -> trusted collected commit is idempotent and history-safe", async () => {
  if (!referenceMeter || !referencePackage) {
    return;
  }
  const owner = await seedWorkspace();
  const target: BillingTarget = owner.target;
  const actor: BillingActor = { kind: "user", id: owner.user.id };
  const now = Date.UTC(2030, 0, 31, 12);
  const runtime = { database: env.D1_DB, registry, now };
  const expiresAt = now + 172_800_000;
  const grantRequestKey = createRandomId();
  const granted = await grantPackage({ target, packageRef: referencePackage, startsAt: now, expiresAt,
    actorId: actor.id, reason: "manual_fixture_grant", requestKey: grantRequestKey, runtime: createTestBillingRuntime(runtime) });
  const quotaEffect = referencePackage.effects.find((effect) => effect.kind === "period_quota");
  if (!quotaEffect || quotaEffect.kind !== "period_quota") {
    throw new Error("quota_fixture_missing");
  }
  const quotaDefinition = registry.getEntitlement(quotaEffect.entitlement);
  if (quotaDefinition.kind !== "period_quota") {
    throw new Error("quota_definition_missing");
  }
  const windows = quotaWindows({ anchor: now, startsAt: now, expiresAt, period: quotaDefinition.period });
  expect(granted.fulfillments.filter((item) => item.effect.startsAt <= now).every((item) => item.status === "succeeded")).toBe(true);
  expect(granted.fulfillments.filter((item) => item.effect.effect.kind === "period_quota").map((item) => ({
    startsAt: item.effect.startsAt, expiresAt: item.effect.expiresAt, period: item.effect.quotaPeriod, status: item.status,
  }))).toEqual(windows.map((window) => ({ startsAt: window.startsAt, expiresAt: window.expiresAt,
    period: { start: window.start, end: window.end }, status: window.startsAt <= now ? "succeeded" : "scheduled" })));
  const ledger = createTestBillingLedger({ database: env.D1_DB });
  const initialBalances = await ledger.getBalanceSummary({ target, now });
  expect(initialBalances.find((balance) => balance.kind === "period_quota")).toMatchObject({
    available: quotaEffect.amount, held: 0, consumed: 0, period: { start: windows[0].start, end: windows[0].end },
  });
  const collector: BillingUsageCollector = { meter: referenceMeter, collect: async () => 2 };
  const adapters = createBillingAdapters({ resources: [], capacities: [], meters: [collector] });
  const client = createTestBillingService({ adapters, runtime });
  const input: TrustedUsageInput = { target, actor, meter: referenceMeter, businessOperation: "reference-operation",
    upperBound: 4, requestKey: createRandomId(), correlationId: createRandomId(), reason: "authorized_fixture_operation" };
  const reserved = await client.usage.reserve(input);
  expect(reserved.ok).toBe(true);
  if (!reserved.ok) {
    return;
  }
  expect(reserved.value.charges.map((charge) => charge.kind).sort()).toEqual(["credit", "period_quota"]);
  const operationId = reserved.value.operationId;
  expect(await client.usage.reserve(input)).toEqual(reserved);
  expect(await client.usage.reserve({ ...input, upperBound: 5 })).toEqual({ ok: false, code: "request_conflict" });
  const command = { target, actor: { kind: "system" as const, id: "fixture-executor" }, operationId, correlationId: input.correlationId, reason: "trusted_fixture_result", requestKey: createRandomId(), evidence: "PRIVATE_EXECUTION_EVIDENCE" };
  await client.usage.markStarted(command);
  const committed = await client.usage.commit({ ...command, requestKey: createRandomId(), executionId: input.correlationId });
  expect(committed).toMatchObject({ ok: true, value: { state: "committed", actualUsage: 2, initiatingActor: actor } });
  await db.update(teamMembershipTable).set({ isActive: 0 }).where(eq(teamMembershipTable.teamId, owner.team.id));
  expect(await client.usage.commit({ ...command, requestKey: createRandomId(), executionId: "wrong-execution" })).toEqual({ ok: false, code: "execution_mismatch" });
  await db.update(teamMembershipTable).set({ isActive: 1 }).where(eq(teamMembershipTable.teamId, owner.team.id));
  const principal = principalFor({ user: owner.user, teamId: owner.team.id });
  await runWithPrincipal(principal, async () => {
    const page = await client.customer.history.listUsage({ target });
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({ operationId, state: "committed" });
    const events = await client.customer.history.listEvents({ target, operationId });
    const fulfillments = await client.customer.history.listFulfillments({ target });
    expect(events.items.map((event) => event.type)).toEqual(expect.arrayContaining(["usage.reserved", "usage.started", "usage.committed"]));
    expect(JSON.stringify({ page, events, fulfillments })).not.toMatch(/PRIVATE_EXECUTION_EVIDENCE|correlationId|requestKey|initiatingActor|sourceId/);
    expect(JSON.stringify(fulfillments)).not.toContain(grantRequestKey);
    const denied = await client.usage.reserve({ ...input, requestKey: createRandomId() });
    expect(denied).toEqual({ ok: false, code: "permission_denied" });
  });
  const key = await seedKey({ userId: owner.user.id, teamId: owner.team.id });
  const machineUsage = await call({ path: `/teams/${owner.team.id}/billing/usage?operationId=${operationId}`, secret: key });
  const machineEvents = await call({ path: `/teams/${owner.team.id}/billing/events?operationId=${operationId}`, secret: key });
  expect(machineUsage.status).toBe(200);
  expect(machineEvents.status).toBe(200);
  expect(billingUsagePageSchema.safeParse(machineUsage.body).success).toBe(true);
  expect(billingTimelinePageSchema.safeParse(machineEvents.body).success).toBe(true);
  const summary = await ledger.getBalanceSummary({ target, now });
  expect(summary.every((balance) => balance.held === 0)).toBe(true);
  expect(summary.filter((balance) => balance.consumed > 0)).toHaveLength(2);
  if (committed.ok) {
    for (const charge of committed.value.settledCharges) {
      const initial = initialBalances.find((balance) => balance.kind === charge.kind);
      expect(summary.find((balance) => balance.kind === charge.kind)).toMatchObject({
        available: initial!.available - charge.amount, held: 0, consumed: charge.amount,
      });
    }
  }
  const nextWindow = windows[1];
  if (nextWindow) {
    const scheduled = granted.fulfillments.find((item) => item.effect.quotaPeriod?.start === nextWindow.start)!;
    expect(scheduled).toMatchObject({ status: "scheduled", grantId: null, attempts: [] });
    const laterRuntime = { ...runtime, now: nextWindow.startsAt };
    await ensureDueGrants({ target, runtime: createTestBillingRuntime(laterRuntime) });
    expect(await getFulfillment({ workspaceId: target.workspaceId, fulfillmentId: scheduled.id, runtime: createTestBillingRuntime(laterRuntime) })).toMatchObject({ status: "succeeded" });
    const laterClient = createTestBillingService({ adapters, runtime: laterRuntime });
    const consumed = await laterClient.usage.consume({ ...input, upperBound: 1, correlationId: createRandomId(), requestKey: createRandomId() });
    expect(consumed.ok).toBe(true);
    if (!consumed.ok) {
      throw new Error("scheduled_quota_consume_failed");
    }
    const quotaCharge = consumed.value.settledCharges.find((charge) => charge.kind === "period_quota")!;
    const afterConsumption = await ledger.getBalanceSummary({ target, now: nextWindow.startsAt });
    expect(afterConsumption.find((balance) => balance.kind === "period_quota")).toMatchObject({
      available: quotaEffect.amount - quotaCharge.amount, consumed: quotaCharge.amount, period: { start: nextWindow.start, end: nextWindow.end },
    });
    expect(await ensureDueGrants({ target, runtime: createTestBillingRuntime(laterRuntime) })).toBe(0);
    expect(await ledger.getBalanceSummary({ target, now: nextWindow.startsAt })).toEqual(afterConsumption);
  }
});

test("usage keyset cursors reject a different workspace or changed filters", async () => {
  const owner = await seedWorkspace();
  const other = await seedWorkspace();
  const ledger = createTestBillingLedger({ database: env.D1_DB });
  const meter = registry.document.meters[0];
  if (!meter) {
    return;
  }
  for (const suffix of ["a", "b"]) {
    await ledger.reserve({ target: owner.target, actor: { kind: "user", id: owner.user.id }, reason: "cursor_fixture",
      correlationId: `cursor-${suffix}`, requestKey: `cursor-${suffix}`, meter, businessOperation: "reference-cursor", upperBound: 0, charges: [] });
  }
  const client = createTestBillingService();
  await runWithPrincipal(principalFor({ user: owner.user }), async () => {
    const first = await client.customer.history.listUsage({ target: owner.target, limit: 1 });
    expect(first.nextCursor).not.toBeNull();
    const next = await client.customer.history.listUsage({ target: owner.target, limit: 1, cursor: first.nextCursor ?? undefined });
    expect(next.items[0]?.operationId).not.toBe(first.items[0]?.operationId);
    await expect(client.customer.history.listUsage({ target: owner.target, limit: 1, state: "released", cursor: first.nextCursor ?? undefined })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await db.insert(teamMembershipTable).values({ teamId: other.team.id, userId: owner.user.id, roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1, isActive: 1 });
    await expect(client.customer.history.listUsage({ target: other.target, limit: 1, cursor: first.nextCursor ?? undefined })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

test.skipIf(!referenceMeter || !referencePackage)("reservation replay and async settlement survive expiry, membership removal and a new default rate", async () => {
  if (!referenceMeter || !referencePackage) {
    return;
  }
  const { createCatalogRegistry } = await import("@xsaas/saas-server/modules/billing/catalog/registry.ts");
  const owner = await seedWorkspace();
  const now = Date.now();
  const runtime = { database: env.D1_DB, registry, now };
  await grantPackage({ target: owner.target, packageRef: referencePackage, startsAt: now,
    expiresAt: now + 60_000, actorId: owner.user.id, reason: "short_manual_fixture", requestKey: createRandomId(), runtime: createTestBillingRuntime(runtime) });
  const adapters = createBillingAdapters({ resources: [], capacities: [], meters: [{ meter: referenceMeter, collect: async () => 1 }] });
  const client = createTestBillingService({ adapters, runtime });
  const input: TrustedUsageInput = { target: owner.target, actor: { kind: "user", id: owner.user.id },
    requestKey: createRandomId(), correlationId: createRandomId(), reason: "delayed_execution_fixture",
    meter: referenceMeter, businessOperation: "reference-delayed", upperBound: 3 };
  const reserved = await client.usage.reserve(input);
  expect(reserved.ok).toBe(true);
  if (!reserved.ok) {
    return;
  }
  const operationId = reserved.value.operationId;
  const extend = { target: owner.target, actor: input.actor, operationId, correlationId: input.correlationId,
    reason: input.reason, requestKey: createRandomId(), upperBound: 4 };
  const extended = await client.usage.extend(extend);
  expect(extended.ok).toBe(true);
  await client.usage.markStarted({ ...extend, requestKey: createRandomId(), evidence: "durable-execution-record" });
  const nextMeter = { ...referenceMeter, revision: referenceMeter.revision + 1, usageUnit: { ...referenceMeter.usageUnit, maximum: Math.floor(referenceMeter.usageUnit.maximum / 2) },
    debits: referenceMeter.debits.map((debit) => ({ ...debit, strategy: { kind: "per_unit" as const, amount: 2 } })) };
  const nextRegistry = createCatalogRegistry({ ...registry.document, meters: [...registry.document.meters, nextMeter] });
  const later = createTestBillingService({ runtime: { ...runtime, registry: nextRegistry, now: now + 120_000 },
    adapters: createBillingAdapters({ resources: [], capacities: [], meters: [{ meter: nextMeter, collect: async () => 1 }] }) });
  await db.update(teamMembershipTable).set({ isActive: 0 }).where(eq(teamMembershipTable.teamId, owner.team.id));
  expect(await later.usage.reserve(input)).toEqual(reserved);
  expect(await later.usage.extend(extend)).toEqual(extended);
  const settlement = { target: owner.target, actor: { kind: "system" as const, id: "fixture-result-recovery" },
    operationId, correlationId: input.correlationId, reason: "recovered_execution", requestKey: createRandomId(),
    executionId: input.correlationId, evidence: "final-durable-execution-record" };
  const result = await later.usage.commit(settlement);
  expect(result).toMatchObject({ ok: true, value: { state: "committed", meter: { id: referenceMeter.id, revision: referenceMeter.revision }, actualUsage: 1 } });
  if (result.ok) {
    expect(result.value.settledCharges.every((charge) => charge.amount === 1)).toBe(true);
    expect(result.value.settledCharges.find((charge) => charge.kind === "period_quota")?.period)
      .toEqual(reserved.value.charges.find((charge) => charge.kind === "period_quota")?.period);
  }
  expect(await later.usage.commit(settlement)).toEqual(result);
});

test("authorized checkout uses actual durable purchase idempotency with a fake provider", async () => {
  const owner = await seedWorkspace();
  const product = registry.document.products.find((entry) => entry.kind === "one_time" && entry.price.amountMinor > 0);
  if (!product) {
    return;
  }
  const { createCatalogRegistry } = await import("@xsaas/saas-server/modules/billing/catalog/registry.ts");
  const offered = createCatalogRegistry({ ...registry.document, sales: [{ id: "fixture.purchase", product: { id: product.id, revision: product.revision } }] });
  let calls = 0;
  let returnedWorkspace: string | null = null;
  const scope = { provider: "stripe" as const, accountId: "acct_fixture", mode: "test" as const };
  const client = createTestBillingService({ runtime: {
    database: env.D1_DB, registry: offered,
    bindings: [{ ...scope, productRef: product, productId: "prod_fixture", priceId: "price_fixture", verifiedPrice: product.price }],
    provider: { scope, createCheckout: async ({ purchase, returnUrl }) => {
      calls += 1;
      returnedWorkspace = new URL(returnUrl).searchParams.get("workspaceId");
      return { sessionId: `cs_${purchase.id}`, url: `https://checkout.example.com/${purchase.id}`, customerId: "cus_fixture", subscriptionId: null, subscriptionItemId: null };
    } },
  } });
  const input = { target: owner.target, productRef: { id: product.id, revision: product.revision }, quantity: 1, requestKey: createRandomId() };
  await runWithPrincipal(principalFor({ user: owner.user, teamId: owner.team.id, scopes: ["billing:read", "billing:write"] }), async () => {
    const first = await client.customer.commerce.startCheckout(input);
    expect(first.payment).toBe("pending");
    expect(await client.customer.commerce.startCheckout(input)).toEqual(first);
    expect(calls).toBe(1);
    expect(returnedWorkspace).toBe(owner.team.id);
    await expect(client.customer.commerce.startCheckout({ ...input, quantity: 2 })).rejects.toMatchObject({ code: "CONFLICT" });
    const history = await client.customer.history.listPurchases({ target: owner.target });
    expect(history.items[0]).toMatchObject({ id: first.purchaseId, status: "pending" });
    expect(JSON.stringify(history)).not.toMatch(/price_fixture|cus_fixture|checkoutUrl|binding/);
    state.checkoutEnabled = false;
    expect(await client.customer.commerce.startCheckout(input)).toEqual(first);
    await expect(client.customer.commerce.startCheckout({ ...input, requestKey: createRandomId() })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect((await client.customer.history.listPurchases({ target: owner.target })).items[0]?.id).toBe(first.purchaseId);
    expect(calls).toBe(1);
  });
  await runWithPrincipal(principalFor({ user: owner.user, scopes: ["billing:read"] }), async () => {
    await expect(client.customer.commerce.startCheckout({ ...input, requestKey: createRandomId() })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(calls).toBe(1);
  });
});
