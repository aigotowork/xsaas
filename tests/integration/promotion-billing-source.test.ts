/// <reference types="@cloudflare/vitest-plugin/types" />
import { createBillingLedgerRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
/** @aiPurpose Real D1 acceptance for trusted reward grants, atomic cancellation and original asset history. */
import { env } from "cloudflare:workers";
import { createTestBillingContext, createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
import { and, eq } from "drizzle-orm";
import { describe, expect, test, vi } from "vitest";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { isBillingEnabled } from "@xsaas/app/config/flags.ts";
import { teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { billingFulfillmentTable, billingPurchaseTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { runWithPrincipal, type ApiKeyPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { createCatalogRegistry, getCatalogRegistry, type CatalogDocument } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { createBillingAdapters } from "@xsaas/saas-server/modules/billing/index.ts";
import { createBillingAccess } from "@xsaas/saas-server/composition/billing/access.ts";
import { ensureDueGrants, getFulfillment, grantFromSource, holdFromSource, previewGrantFromSource, revokeFromSource, isPromotionRecipientReady, type Fulfillment, type GrantFromSourceInput } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import { PROMOTION_SYSTEM_ACTOR_ID } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import { getBillingSummary, listBillingEvents, listBillingFulfillments } from "@xsaas/saas-server/modules/billing/history/service.ts";
import { createBillingLedger, targetKey, PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey } from "@xsaas/saas-server/modules/billing/ledger/index.ts";

vi.mock("@xsaas/app/config/flags.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@xsaas/app/config/flags.ts")>()), isBillingEnabled: () => false,
}));

const START = Date.UTC(2026, 0, 31);
const DAY_MS = 86_400_000;
const WALLET = { id: "promotion-acceptance-credit", revision: 1 };
const PACKAGE = { id: "promotion-acceptance-package", revision: 1 };

describe("promotion source against real D1 (no provider writes)", () => {
  test("preview and mutation issue scaled explicit credits with truthful source and system actor", async () => {
    const fixture = await sourceFixture();
    const preview = previewGrantFromSource({ ...fixture.input, runtime: fixture.runtime });
    const result = await grantFromSource({ ...fixture.input, runtime: fixture.runtime });
    expect(result.fulfillments.map((item) => item.effect)).toEqual(preview.effects);
    expect(result.fulfillments[0].status).toBe("succeeded");
    await assertSourceFunding({ fixture, fulfillments: result.fulfillments });
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items[0]).toMatchObject({ sourceKind: "promotion",
      sourceId: fixture.input.source.rewardId, amount: 6, startsAt: START, expiresAt: START + 7 * DAY_MS });
    const events = (await fixture.ledger.listEvents({ target: fixture.input.target })).items;
    expect(events.filter((event) => event.type === "credits.granted")[0].actor).toEqual({ kind: "system", id: PROMOTION_SYSTEM_ACTOR_ID });
    expect(events.some((event) => event.type === "fulfillment.pending")).toBe(true);
    expect(events.some((event) => event.type === "fulfillment.succeeded")).toBe(true);
    const purchases = await createTestBillingContext(fixture.runtime).db.select().from(billingPurchaseTable).where(eq(billingPurchaseTable.workspaceId, fixture.input.target.workspaceId));
    expect(purchases).toEqual([]);
  });

  test("concurrent retries reuse original fulfillment and ledger and reject changed source parameters globally", async () => {
    const fixture = await sourceFixture();
    const [first, second] = await Promise.all([
      grantFromSource({ ...fixture.input, runtime: fixture.runtime }), grantFromSource({ ...fixture.input, runtime: fixture.runtime }),
    ]);
    expect(second.fulfillments.map((item) => item.id)).toEqual(first.fulfillments.map((item) => item.id));
    for (const input of [
      { ...fixture.input, quantity: 4 }, { ...fixture.input, startsAt: START + 1 },
      { ...fixture.input, expiresAt: START + DAY_MS }, { ...fixture.input, packageRef: { ...PACKAGE, revision: 2 } },
      { ...fixture.input, target: { workspaceId: crypto.randomUUID() } },
      { ...fixture.input, target: { ...fixture.input.target, resource: { kind: "project", id: "another" } } },
    ]) {
      await expect(grantFromSource({ ...input, runtime: fixture.runtime })).rejects.toMatchObject({ code: "billing_request_conflict" });
    }
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toHaveLength(1);
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items).toHaveLength(1);
    await assertSourceFunding({ fixture, fulfillments: first.fulfillments });
  });

  test("interrupted ledger-link recovery preserves original expiry and cannot revive expired credits", async () => {
    const fixture = await sourceFixture();
    fixture.input.expiresAt = START + 2 * DAY_MS;
    const original = (await grantFromSource({ ...fixture.input, runtime: fixture.runtime })).fulfillments[0];
    await createTestBillingContext(fixture.runtime).db.update(billingFulfillmentTable).set({ status: "processing", grantId: null })
      .where(eq(billingFulfillmentTable.id, original.id));
    fixture.runtime.now = START + 10 * DAY_MS;
    await ensureDueGrants({ target: fixture.input.target, runtime: fixture.runtime });
    const recovered = await getFulfillment({ workspaceId: fixture.input.target.workspaceId, fulfillmentId: original.id, runtime: fixture.runtime });
    expect(recovered).toMatchObject({ id: original.id, status: "succeeded", grantId: original.grantId });
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toHaveLength(1);
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.input.target }))[0].available).toBe(0);
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items[0].expiresAt).toBe(fixture.input.expiresAt);
    await assertSourceFunding({ fixture, fulfillments: [recovered!] });
  });

  test("source retry resumes the blocked original effect after a definition returns", async () => {
    const fixture = await sourceFixture();
    fixture.input.startsAt = START + DAY_MS;
    const registry = fixture.runtime.registry;
    const selected = (await grantFromSource({ ...fixture.input, runtime: fixture.runtime })).fulfillments[0];
    fixture.runtime.now = START + DAY_MS;
    fixture.runtime.registry = { ...registry, getWallet() { throw new Error("catalog_unknown_definition"); } };
    const blocked = (await grantFromSource({ ...fixture.input, runtime: fixture.runtime })).fulfillments[0];
    expect(blocked.status).toBe("blocked");
    fixture.runtime.now += 60_000;
    fixture.runtime.registry = registry;
    const restored = (await grantFromSource({ ...fixture.input, runtime: fixture.runtime })).fulfillments[0];
    expect(restored).toMatchObject({ id: selected.id, status: "succeeded" });
    expect(restored.attempts.map((attempt) => attempt.outcome)).toEqual(["blocked", "succeeded"]);
    await assertSourceFunding({ fixture, fulfillments: [restored] });
  });

  test("due recovery pauses for the target personal owner's ban and resumes the original effect after unban", async () => {
    const fixture = await sourceFixture();
    const db = getDB();
    fixture.input.startsAt = START + DAY_MS;
    const original = (await grantFromSource({ ...fixture.input, runtime: fixture.runtime })).fulfillments[0];
    expect(await isPromotionRecipientReady({ target: fixture.input.target, expectedUserId: fixture.owner.id, runtime: fixture.runtime })).toBe(true);
    expect(await isPromotionRecipientReady({ target: fixture.input.target, expectedUserId: "other-beneficiary", runtime: fixture.runtime })).toBe(false);
    await db.update(userTable).set({ bannedAt: new Date(START) }).where(eq(userTable.id, fixture.owner.id));
    fixture.runtime.now = fixture.input.startsAt;
    await ensureDueGrants({ target: fixture.input.target, runtime: fixture.runtime });
    const suspended = await getFulfillment({ workspaceId: fixture.input.target.workspaceId, fulfillmentId: original.id, runtime: fixture.runtime });
    expect(suspended).toMatchObject({ id: original.id, status: "retry_wait", code: "recipient_suspended", grantId: null });
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toEqual([]);
    const receipt = await env.D1_DB.prepare('SELECT * FROM billing_receipt WHERE "requestKey" = ?').bind(`fulfillment:${original.id}`).first();
    expect(receipt).toBeNull();
    await db.update(userTable).set({ bannedAt: null }).where(eq(userTable.id, fixture.owner.id));
    fixture.runtime.now += 60_000;
    await ensureDueGrants({ target: fixture.input.target, runtime: fixture.runtime });
    const resumed = await getFulfillment({ workspaceId: fixture.input.target.workspaceId, fulfillmentId: original.id, runtime: fixture.runtime });
    expect(resumed).toMatchObject({ id: original.id, status: "succeeded", effect: { expiresAt: original.effect.expiresAt } });
    expect(resumed?.attempts.map((attempt) => attempt.outcome)).toEqual(["retry_wait", "succeeded"]);
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toHaveLength(1);
  });

  test("unverified and shared recipients pause without a permanent failed grant receipt", async () => {
    const fixture = await sourceFixture();
    const db = getDB();
    await db.update(userTable).set({ emailVerified: false }).where(eq(userTable.id, fixture.owner.id));
    const pending = (await grantFromSource({ ...fixture.input, runtime: fixture.runtime })).fulfillments[0];
    expect(pending).toMatchObject({ status: "retry_wait", code: "recipient_not_ready" });
    await db.update(userTable).set({ emailVerified: true, emailVerifiedAt: new Date(START) }).where(eq(userTable.id, fixture.owner.id));
    fixture.runtime.now = START + 60_000;
    await ensureDueGrants({ target: fixture.input.target, runtime: fixture.runtime });
    expect((await getFulfillment({ workspaceId: fixture.input.target.workspaceId, fulfillmentId: pending.id, runtime: fixture.runtime }))?.status).toBe("succeeded");
    const shared = await sourceFixture();
    await db.update(teamTable).set({ personalOwnerId: null }).where(eq(teamTable.id, shared.input.target.workspaceId));
    expect(await isPromotionRecipientReady({ target: shared.input.target, runtime: shared.runtime })).toBe(false);
    expect((await grantFromSource({ ...shared.input, runtime: shared.runtime })).fulfillments[0]).toMatchObject({ status: "retry_wait", code: "recipient_not_ready" });
    expect((await shared.ledger.listGrants({ target: shared.input.target })).items).toEqual([]);
  });

  test("ban after grant planning rolls back the funding batch and late unban cannot extend expiry", async () => {
    const fixture = await sourceFixture();
    fixture.input.expiresAt = START + DAY_MS;
    const database = beforeFunding({ database: env.D1_DB, before: async () => {
      await getDB().update(userTable).set({ bannedAt: new Date(START) }).where(eq(userTable.id, fixture.owner.id));
    } });
    const suspended = (await grantFromSource({ ...fixture.input, runtime: createTestBillingRuntime({ ...fixture.runtime, database, repo: undefined }) })).fulfillments[0];
    expect(suspended).toMatchObject({ status: "retry_wait", code: "recipient_suspended", grantId: null });
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toEqual([]);
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items).toEqual([]);
    await getDB().update(userTable).set({ bannedAt: null }).where(eq(userTable.id, fixture.owner.id));
    fixture.runtime.now = START + 2 * DAY_MS;
    await ensureDueGrants({ target: fixture.input.target, runtime: fixture.runtime });
    const grants = (await fixture.ledger.listGrants({ target: fixture.input.target })).items;
    expect(grants).toHaveLength(1);
    expect(grants[0].expiresAt).toBe(fixture.input.expiresAt);
    expect((await fixture.ledger.getBalanceSummary({ target: fixture.input.target }))[0].available).toBe(0);
  });

  test("cancel before the first plan permanently fences source and globally binds original target", async () => {
    const fixture = await sourceFixture();
    const cancel = { source: fixture.input.source, target: fixture.input.target, runtime: fixture.runtime };
    expect((await revokeFromSource(cancel)).revocations).toEqual([]);
    await expect(grantFromSource({ ...fixture.input, runtime: fixture.runtime })).rejects.toThrow("source_canceled");
    await expect(revokeFromSource({ ...cancel, target: { workspaceId: crypto.randomUUID() } })).rejects.toMatchObject({ code: "billing_request_conflict" });
    await ensureDueGrants({ target: fixture.input.target, runtime: fixture.runtime });
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toEqual([]);
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items).toEqual([]);
  });

  test("scheduled cancellation survives due recovery and source replay without minting", async () => {
    const fixture = await sourceFixture();
    fixture.input.startsAt = START + DAY_MS;
    const pending = await grantFromSource({ ...fixture.input, runtime: fixture.runtime });
    expect(pending.fulfillments[0].status).toBe("scheduled");
    const canceled = await revokeFromSource({ source: fixture.input.source, target: fixture.input.target, runtime: fixture.runtime });
    expect(canceled.fulfillments[0].status).toBe("canceled");
    fixture.runtime.now = START + 2 * DAY_MS;
    expect(await ensureDueGrants({ target: fixture.input.target, runtime: fixture.runtime })).toBe(0);
    await expect(grantFromSource({ ...fixture.input, runtime: fixture.runtime })).rejects.toThrow("source_canceled");
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toEqual([]);
  });

  test("hold before grant fences issuance while holding an issued source preserves its assets", async () => {
    const pending = await sourceFixture();
    await holdFromSource({ source: pending.input.source, target: pending.input.target, runtime: pending.runtime });
    await expect(grantFromSource({ ...pending.input, runtime: pending.runtime })).rejects.toThrow("source_held");
    expect((await pending.ledger.listGrants({ target: pending.input.target })).items).toEqual([]);
    const issued = await sourceFixture();
    const original = await grantFromSource({ ...issued.input, runtime: issued.runtime });
    const held = await holdFromSource({ source: issued.input.source, target: issued.input.target, runtime: issued.runtime });
    expect(held.fulfillments[0].id).toBe(original.fulfillments[0].id);
    expect(held.fulfillments[0].status).toBe("succeeded");
    expect((await issued.ledger.getBalanceSummary({ target: issued.input.target }))[0].available).toBe(6);
  });

  test("hold after ledger planning atomically prevents the pending funding batch", async () => {
    const fixture = await sourceFixture();
    const database = beforeFunding({ database: env.D1_DB, before: async () => {
      await holdFromSource({ source: fixture.input.source, target: fixture.input.target, runtime: fixture.runtime });
    } });
    await expect(grantFromSource({ ...fixture.input, runtime: createTestBillingRuntime({ ...fixture.runtime, database, repo: undefined }) })).rejects.toThrow("source_held");
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toEqual([]);
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items).toEqual([]);
  });

  test("closure after grant planning but before funding batch rolls back every source and bucket insert", async () => {
    const fixture = await sourceFixture();
    let intercepted = false;
    const database = beforeFunding({ database: env.D1_DB, before: async () => {
      intercepted = true;
      await revokeFromSource({ source: fixture.input.source, target: fixture.input.target, runtime: fixture.runtime });
    } });
    await expect(grantFromSource({ ...fixture.input, runtime: createTestBillingRuntime({ ...fixture.runtime, database, repo: undefined }) })).rejects.toThrow("source_canceled");
    expect(intercepted).toBe(true);
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toEqual([]);
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items).toEqual([]);
    const facts = await env.D1_DB.prepare('SELECT * FROM billing_source WHERE "sourceId" = ?').bind(fixture.input.source.rewardId).all();
    expect(facts.results).toEqual([]);
  });

  test("racing grant and cancellation settle at a closed source with no spendable reward", async () => {
    const fixture = await sourceFixture();
    const outcomes = await Promise.allSettled([
      grantFromSource({ ...fixture.input, runtime: fixture.runtime }),
      revokeFromSource({ source: fixture.input.source, target: fixture.input.target, runtime: fixture.runtime }),
    ]);
    expect(outcomes[1].status).toBe("fulfilled");
    await ensureDueGrants({ target: fixture.input.target, runtime: fixture.runtime });
    await revokeFromSource({ source: fixture.input.source, target: fixture.input.target, runtime: fixture.runtime });
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items.every((bucket) => bucket.available === 0)).toBe(true);
    await expect(grantFromSource({ ...fixture.input, runtime: fixture.runtime })).rejects.toThrow("source_canceled");
  });

  test("system reversal retains original held and consumed amounts and replay receipt", async () => {
    const fixture = await sourceFixture();
    fixture.input.quantity = 10;
    await grantFromSource({ ...fixture.input, runtime: fixture.runtime });
    const command = { target: fixture.input.target, actor: { kind: "user", id: "initiator" } as const, reason: "trusted_task", correlationId: "task",
      businessOperation: "task", meter: { id: "task-meter", revision: 1 } };
    expect((await fixture.ledger.consume({ ...command, requestKey: "consume", upperBound: 3,
      charges: [{ kind: "credit", definition: WALLET, unit: "credit", amount: 3 }] })).ok).toBe(true);
    expect((await fixture.ledger.reserve({ ...command, requestKey: "hold", upperBound: 4,
      charges: [{ kind: "credit", definition: WALLET, unit: "credit", amount: 4 }] })).ok).toBe(true);
    const cancel = { source: fixture.input.source, target: fixture.input.target, runtime: fixture.runtime };
    const result = await revokeFromSource(cancel);
    expect(result.requiresReview).toBe(true);
    expect(result.revocations[0]).toMatchObject({ reversed: 13, held: 4, consumed: 3, requiresReview: true });
    expect((await revokeFromSource(cancel)).revocations).toEqual(result.revocations);
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items[0]).toMatchObject({ available: 0, held: 4, consumed: 3, reversed: 13, revoked: true });
    const event = (await fixture.ledger.listEvents({ target: fixture.input.target })).items.find((item) => item.type === "grant.revoked");
    expect(event?.actor).toEqual({ kind: "system", id: PROMOTION_SYSTEM_ACTOR_ID });
  });

  test("real live-authorized history preserves promotion assets with collection disabled", async () => {
    const db = getDB();
    const [user] = await db.insert(userTable).values({ email: `${crypto.randomUUID()}@example.com`, emailVerified: true, emailVerifiedAt: new Date() }).returning();
    const [team] = await db.insert(teamTable).values({ name: "Source history", slug: crypto.randomUUID(), personalOwnerId: user.id }).returning();
    await db.insert(teamMembershipTable).values({ teamId: team.id, userId: user.id, roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1, isActive: 1 });
    const fixture = await sourceFixture({ workspaceId: team.id });
    await grantFromSource({ ...fixture.input, runtime: fixture.runtime });
    const principal: ApiKeyPrincipal = { kind: "api-key", keyId: crypto.randomUUID(), userId: user.id, user, teams: [], scopes: ["billing:read"], audience: { type: "team", teamId: team.id } };
    const access = createBillingAccess({ adapters: createBillingAdapters({ resources: [], capacities: [], meters: [] }) });
    const reads = await runWithPrincipal(principal, async () => ({
      summary: await getBillingSummary({ target: fixture.input.target, runtime: fixture.runtime, access, enabled: isBillingEnabled() }),
      events: await listBillingEvents({ target: fixture.input.target, runtime: fixture.runtime, access }),
      fulfillments: await listBillingFulfillments({ target: fixture.input.target, runtime: fixture.runtime, access }),
    }));
    expect(reads.summary.enabled).toBe(false);
    expect(reads.summary.balances[0].available).toBe(6);
    expect(reads.summary.grants[0].sourceKind).toBe("promotion");
    expect(reads.events.items.some((event) => event.sourceKind === "promotion")).toBe(true);
    expect(reads.fulfillments.items[0].sourceKind).toBe("promotion");
    const safe = JSON.stringify(reads);
    expect(safe).not.toContain(fixture.input.source.rewardId);
    expect(safe).not.toContain(PROMOTION_SYSTEM_ACTOR_ID);
    await db.update(teamMembershipTable).set({ isActive: 0 }).where(and(eq(teamMembershipTable.teamId, team.id), eq(teamMembershipTable.userId, user.id)));
    await expect(runWithPrincipal(principal, () => getBillingSummary({ target: fixture.input.target, runtime: fixture.runtime, access, enabled: isBillingEnabled() }))).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

async function sourceFixture({ workspaceId }: { workspaceId?: string } = {}) {
  const db = getDB();
  let personalWorkspaceId = workspaceId;
  let owner: typeof userTable.$inferSelect;
  if (workspaceId) {
    const existing = await db.select({ user: userTable }).from(teamTable).innerJoin(userTable, eq(userTable.id, teamTable.personalOwnerId))
      .where(eq(teamTable.id, workspaceId)).get();
    if (!existing) {
      throw new Error("expected_personal_owner_fixture");
    }
    owner = existing.user;
  } else {
    [owner] = await db.insert(userTable).values({ email: `${crypto.randomUUID()}@example.com`, emailVerified: true, emailVerifiedAt: new Date() }).returning();
    const [team] = await db.insert(teamTable).values({ name: "Promotion recipient", slug: crypto.randomUUID(), personalOwnerId: owner.id }).returning();
    personalWorkspaceId = team.id;
  }
  if (!personalWorkspaceId) {
    throw new Error("expected_personal_workspace_fixture");
  }
  const baseline = getCatalogRegistry().document;
  const document: CatalogDocument = { ...baseline,
    wallets: [...baseline.wallets, { ...WALLET, kind: "credit_wallet", name: "Reward credits", scope: { kind: "workspace" }, unit: { id: "credit", maximum: 1000 }, consumption: "earliest_expiry_first" }],
    packages: [...baseline.packages, { ...PACKAGE, kind: "package", name: "Explicit reward", effects: [{ id: "reward", kind: "credit_grant", wallet: WALLET, amount: 2,
      eligibility: "explicit_grant", schedule: { kind: "payment_once" }, expiry: { kind: "after_days", days: 7 } }] }] };
  const runtime = createTestBillingRuntime({ database: env.D1_DB, registry: createCatalogRegistry(document), bindings: [], now: START });
  const input: GrantFromSourceInput = { source: { kind: "promotion", rewardId: crypto.randomUUID() }, target: { workspaceId: personalWorkspaceId },
    packageRef: PACKAGE, quantity: 3, startsAt: START, expiresAt: START + 30 * DAY_MS };
  return { input, runtime, owner, ledger: createBillingLedger({ repo: createBillingLedgerRepo({ db: createTestBillingContext(runtime).db }), now: () => runtime.now }) };
}

async function assertSourceFunding({ fixture, fulfillments }: {
  fixture: Awaited<ReturnType<typeof sourceFixture>>;
  fulfillments: Fulfillment[];
}) {
  const scopeKey = targetKey(fixture.input.target);
  const records = await env.D1_DB.prepare(`SELECT f.id AS "fulfillmentId", f."effectSnapshot", f."scopeKey",
      s."sourceRecordId", s.parameters AS "sourceParameters", g."grantId", g.amount, g."startsAt", g."expiresAt",
      b."bucketId", l."entryId", l."availableDelta", l."heldDelta", l."consumedDelta", l."expiredDelta", l."reversedDelta",
      e."eventId", e."actorKind", e."actorId", e.type AS "eventType"
    FROM billing_fulfillment f
    LEFT JOIN billing_grant g ON g."grantId" = f."grantId" AND g."scopeKey" = f."scopeKey"
      AND g."sourceKind" = f."sourceKind" AND g."sourceId" = f."sourceId" AND g."sourceKey" = f."effectKey"
      AND g."packageId" = f."packageId" AND g."packageRevision" = f."packageRevision" AND g."effectId" = f."effectId"
    LEFT JOIN billing_source s ON s."sourceRecordId" = g."sourceRecordId" AND s."scopeKey" = g."scopeKey"
      AND s."sourceKey" = g."sourceKey" AND s."sourceKind" = g."sourceKind" AND s."sourceId" = g."sourceId"
    LEFT JOIN billing_bucket b ON b."grantId" = g."grantId" AND b."scopeKey" = g."scopeKey"
      AND b."definitionId" = g."definitionId" AND b."definitionRevision" = g."definitionRevision" AND b.unit = g.unit
      AND b."startsAt" = g."startsAt" AND b."expiresAt" IS g."expiresAt"
    LEFT JOIN billing_ledger l ON l."bucketId" = b."bucketId" AND l."scopeKey" = b."scopeKey" AND l."availableDelta" > 0
    LEFT JOIN billing_event e ON e."eventId" = l."eventId" AND e."scopeKey" = f."scopeKey"
      AND e."grantId" = g."grantId" AND e."fulfillmentId" = f.id AND e."sourceId" = f."sourceId"
      AND e."sourceKey" = f."effectKey" AND e."packageId" = f."packageId" AND e."packageRevision" = f."packageRevision"
    WHERE f."sourceKind" = 'promotion' AND f."sourceId" = ? AND f."scopeKey" = ?`)
    .bind(fixture.input.source.rewardId, scopeKey).all<{
      fulfillmentId: string; effectSnapshot: string; sourceParameters: string;
    }>();
  expect(fulfillments).toHaveLength(1);
  expect(records.results).toHaveLength(fulfillments.length);
  for (const fulfillment of fulfillments) {
    const row = records.results.find((record) => record.fulfillmentId === fulfillment.id);
    expect(row).toMatchObject({ fulfillmentId: fulfillment.id, grantId: fulfillment.grantId, scopeKey,
      sourceRecordId: expect.any(String), bucketId: expect.any(String), entryId: expect.any(String), eventId: expect.any(String),
      amount: 2 * fixture.input.quantity, startsAt: fulfillment.effect.startsAt, expiresAt: fulfillment.effect.expiresAt,
      availableDelta: 2 * fixture.input.quantity, heldDelta: 0, consumedDelta: 0, expiredDelta: 0, reversedDelta: 0,
      eventType: "credits.granted", actorKind: "system", actorId: PROMOTION_SYSTEM_ACTOR_ID });
    expect(JSON.parse(row!.effectSnapshot)).toEqual(fulfillment.effect);
    expect(JSON.parse(row!.sourceParameters)).toMatchObject({ target: fixture.input.target,
      sourceKind: "promotion", sourceId: fixture.input.source.rewardId, sourceKey: fulfillment.effect.key,
      fulfillmentId: fulfillment.id, effects: [{ effectId: "reward", packageRef: fixture.input.packageRef,
        definition: WALLET, kind: "credit", unit: "credit", amount: 2 * fixture.input.quantity,
        startsAt: fulfillment.effect.startsAt, expiresAt: fulfillment.effect.expiresAt }] });
  }
  const receipts = await env.D1_DB.prepare('SELECT "requestKey", parameters FROM billing_commerce_request WHERE "scopeKey" = ? AND "requestKey" IN (?, ?)')
    .bind(PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey({ rewardId: fixture.input.source.rewardId, phase: "owner" }),
      promotionSourceRequestKey({ rewardId: fixture.input.source.rewardId, phase: "grant" })).all<{ requestKey: string; parameters: string }>();
  expect(receipts.results).toHaveLength(2);
  const owner = receipts.results.find((receipt) => receipt.requestKey === promotionSourceRequestKey({ rewardId: fixture.input.source.rewardId, phase: "owner" }));
  const grant = receipts.results.find((receipt) => receipt.requestKey === promotionSourceRequestKey({ rewardId: fixture.input.source.rewardId, phase: "grant" }));
  expect(JSON.parse(owner!.parameters)).toEqual(fixture.input.target);
  expect(JSON.parse(grant!.parameters)).toEqual({ input: fixture.input, effects: fulfillments.map((fulfillment) => fulfillment.effect) });
}

function beforeFunding({ database, before }: { database: D1Database; before: () => Promise<void> }): D1Database {
  let intercepted = false;
  return { prepare: (query) => database.prepare(query), batch<T>(statements: D1PreparedStatement[]) { return database.batch<T>(statements); }, exec: (query) => database.exec(query), dump: () => database.dump(),
    withSession(constraint) {
      const session = database.withSession(constraint);
      let funding = false;
      return { prepare(query) {
        funding ||= query.startsWith("INSERT INTO billing_source ");
        return session.prepare(query);
      }, async batch<T>(statements: D1PreparedStatement[]) {
        if (funding && !intercepted) {
          intercepted = true;
          await before();
        }
        return session.batch<T>(statements);
      }, getBookmark: () => session.getBookmark() };
    } };
}
