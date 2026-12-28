import { createBillingLedgerRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
/** @aiPurpose Prove curated reads on real D1, including time units, authoritative balances and no durable writes. */
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { expect, test } from "vitest";

import { FEATURE_KEYS, FEATURE_OVERRIDE_HISTORY_LIMIT } from "@xsaas/app/config/features/contracts.ts";
import { createDatabaseClient, getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { billingFulfillmentTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { featureOverrideChangeTable } from "@xsaas/saas-server/modules/configuration/storage/feature-flags-schema.ts";
import { scheduledJobTable } from "@xsaas/app/db/schema.ts";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { createApplicationDatabaseInspector } from "@xsaas/saas-server/composition/admin/database-inspector.ts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { GrantEffect } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import { getFulfillment, listFulfillments } from "@xsaas/saas-server/modules/billing/fulfillment/service.ts";
import { createBillingLedger, targetFields } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import type { BillingCommand, SourceGrantEffect } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { SCHEDULED_JOB_TYPES } from "@xsaas/saas-server/modules/scheduler/jobs.ts";
import { createSchedulerRepo } from "@xsaas/saas-server/modules/scheduler/repository/index.ts";
import { DATABASE_SCENARIO_IDS } from "@xsaas/saas-server/modules/diagnostics/schemas/database-scenario.schema.ts";
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";

const START = Date.UTC(2026, 10, 1, 1);
const WALLET = { id: "scenario-credits", revision: 1 };
const PACKAGE = { id: "scenario-package", revision: 1 };
const SNAPSHOT_TABLES = ["scheduled_job", "billing_fulfillment", "billing_fulfillment_attempt", "billing_bucket", "billing_balance", "billing_grant", "billing_receipt", "billing_ledger", "billing_event", "billing_operation", "feature_override_change"];

test("directory provides translated semantics and declared parameter choices in every locale", async () => {
  for (const locale of LOCALES) {
    const directory = await createApplicationDatabaseInspector().list({ locale });
    expect(directory.map((item) => item.id)).toEqual(DATABASE_SCENARIO_IDS);
    const featureHistory = directory.find((item) => item.id === "feature-changes");
    expect(featureHistory?.resultDescription).toContain(String(FEATURE_OVERRIDE_HISTORY_LIMIT));
    for (const scenario of directory) {
      for (const value of [scenario.title, scenario.description, scenario.whenToUse, scenario.resultDescription, scenario.emptyDescription, scenario.source]) {
        expect(value.length).toBeGreaterThan(0);
        expect(value).not.toContain("Client.Admin.DatabaseScenarios");
      }
    }
  }
});

test("job filters bind ISO dates as Unix seconds, limit results and omit payloads without deleting jobs", async () => {
  const dedupePrefix = crypto.randomUUID();
  await getDB().insert(scheduledJobTable).values([0, 1000, 2000].map((offset) => ({
    type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY,
    dedupeKey: `${dedupePrefix}:${offset}`,
    payload: { entryId: "sensitive-payload" },
    runAt: new Date(START + offset),
  })));
  const parameters = { type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY, from: new Date(START).toISOString(), until: new Date(START + 2000).toISOString(), limit: "1" };
  const before = await snapshot();
  const result = await createApplicationDatabaseInspector().run({ id: "scheduled-jobs", parameters, locale: "en" });
  expect(result.rows).toHaveLength(1);
  expect(result.rows[0]).toMatchObject({ runAt: new Date(START).toISOString(), type: parameters.type });
  expect(result.truncated).toBe(true);
  expect(result.queries?.[0].parameters).toEqual([parameters.type, START / 1000, (START + 2000) / 1000, 2]);
  expect(result.queries?.[0].sql).toContain("?");
  expect(result.queries?.[0].sql).not.toContain("payload");
  expect(JSON.stringify(result.rows)).not.toContain("sensitive-payload");
  const complete = await createApplicationDatabaseInspector().run({ id: "scheduled-jobs", parameters: { ...parameters, limit: "2" }, locale: "zh" });
  expect(complete.rows.map((row) => row.runAt)).toEqual([new Date(START).toISOString(), new Date(START + 1000).toISOString()]);
  expect(complete.truncated).toBe(false);
  const fractional = await createApplicationDatabaseInspector().run({ id: "scheduled-jobs", parameters: { ...parameters,
    from: new Date(START + 500).toISOString(), until: new Date(START + 1500).toISOString() }, locale: "en" });
  expect(fractional.rows.map((row) => row.runAt)).toEqual([new Date(START + 1000).toISOString()]);
  const originalList = await createSchedulerRepo({ db: getDB() }).listScheduledJobs();
  expect(originalList.find((row) => row.dedupeKey === `${dedupePrefix}:0`)?.payload).toEqual({ entryId: "sensitive-payload" });
  const blank = await createApplicationDatabaseInspector().run({ id: "scheduled-jobs", parameters: { type: "", from: "", until: "", limit: "" }, locale: "en" });
  expect(blank.rows).toHaveLength(3);
  expect(await snapshot()).toEqual(before);
});

test("balances reuse expiry, future activation, holds and quota caps while isolating resource accounts", async () => {
  const now = Date.now();
  const target = { workspaceId: crypto.randomUUID() };
  const ledger = createBillingLedger({ repo: createBillingLedgerRepo({ db: createDatabaseClient({ session: env.D1_DB.withSession("first-primary") }) }), now: () => now });
  const command: BillingCommand = { target, requestKey: "initial", actor: { kind: "system", id: "scenario-test" }, reason: "scenario-fixture", correlationId: crypto.randomUUID() };
  const base: SourceGrantEffect = { effectId: "credit", packageRef: PACKAGE, kind: "credit", definition: WALLET, unit: "credit", amount: 10, mode: "add", startsAt: now - 1000, expiresAt: null };
  for (const [key, effect] of [
    ["valid", base], ["expired", { ...base, amount: 40, expiresAt: now - 1 }],
    ["future", { ...base, amount: 70, startsAt: now + 60_000 }],
  ] as const) {
    expect((await ledger.grantSource({ ...command, requestKey: key, sourceKey: key, sourceKind: "manual", sourceId: key, effects: [effect] })).ok).toBe(true);
  }
  expect((await ledger.grantSource({ ...command, target: { ...target, resource: { kind: "project", id: "separate" } }, requestKey: "resource", sourceKey: "resource", sourceKind: "manual", sourceId: "resource", effects: [{ ...base, amount: 90 }] })).ok).toBe(true);
  expect((await ledger.reserve({ ...command, requestKey: "hold", businessOperation: "scenario-hold", meter: { id: "scenario-meter", revision: 1 }, upperBound: 3,
    charges: [{ kind: "credit", definition: WALLET, unit: "credit", amount: 3 }] })).ok).toBe(true);
  const period = { start: now - 60_000, end: now + 60_000 };
  for (const [key, amount, mode] of [["base-a", 5, "base"], ["base-b", 7, "base"], ["addon", 2, "add"]] as const) {
    expect((await ledger.grantSource({ ...command, requestKey: key, sourceKey: key, sourceKind: "manual", sourceId: key,
      effects: [{ ...base, kind: "period_quota", definition: { id: "scenario-quota", revision: 1 }, unit: "request", period, amount, mode }] })).ok).toBe(true);
  }
  const before = await snapshot();
  const result = await createApplicationDatabaseInspector().run({ id: "billing-balances", parameters: { workspaceId: target.workspaceId }, locale: "en" });
  expect(result.rows).toEqual(expect.arrayContaining([
    expect.objectContaining({ kind: "credit", available: 7, held: 3, consumed: 0 }),
    expect.objectContaining({ kind: "period_quota", available: 9, periodStart: new Date(period.start).toISOString(), periodEnd: new Date(period.end).toISOString() }),
  ]));
  expect(result.rows).toHaveLength(2);
  expect(result.queries).toBeUndefined();
  expect(await snapshot()).toEqual(before);
});

test("fulfillment filtering uses milliseconds and exposes recorded errors in both list and detail", async () => {
  const workspaceId = crypto.randomUUID();
  const db = drizzle(env.D1_DB);
  const rows = await db.insert(billingFulfillmentTable).values([
    fulfillmentFixture({ target: { workspaceId }, offset: 0, code: "definition_unavailable" }),
    fulfillmentFixture({ target: { workspaceId, resource: { kind: "project", id: "child" } }, offset: 1, code: null }),
    fulfillmentFixture({ target: { workspaceId }, offset: 2, code: null }),
    fulfillmentFixture({ target: { workspaceId: crypto.randomUUID() }, offset: 0, code: "other-workspace" }),
  ]).returning();
  const parameters = { workspaceId, status: "blocked", from: new Date(START).toISOString(), until: new Date(START + 2).toISOString(), limit: "1" };
  const before = await snapshot();
  const result = await createApplicationDatabaseInspector().run({ id: "billing-fulfillments", parameters, locale: "en" });
  expect(result.rows).toHaveLength(1);
  expect(result.rows[0]).toMatchObject({ id: rows[1].id, code: null, resourceId: "child", reason: "original-grant-reason" });
  expect(result.truncated).toBe(true);
  const complete = await createApplicationDatabaseInspector().run({ id: "billing-fulfillments", parameters: { ...parameters, limit: "2" }, locale: "en" });
  expect(complete.rows.map((row) => row.id)).toEqual([rows[1].id, rows[0].id]);
  expect(complete.rows[1].code).toBe("definition_unavailable");
  expect(complete.truncated).toBe(false);
  const runtime = createTestBillingRuntime({ database: env.D1_DB, now: START });
  expect((await getFulfillment({ workspaceId, fulfillmentId: rows[0].id, runtime }))?.code).toBe("definition_unavailable");
  expect((await listFulfillments({ workspaceId, runtime })).items.find((row) => row.id === rows[1].id)?.code).toBeNull();
  expect(await getFulfillment({ workspaceId: "different-workspace", fulfillmentId: rows[0].id, runtime })).toBeNull();
  expect(await snapshot()).toEqual(before);
});

test("feature history preserves booleans and inherited null within its bounded global window", async () => {
  const key = FEATURE_KEYS[0];
  await env.D1_DB.batch(Array.from({ length: FEATURE_OVERRIDE_HISTORY_LIMIT + 1 }, (_, index) => {
    const query = getDB().insert(featureOverrideChangeTable).values({
      key, revision: index + 1, previousValue: index === 0 ? null : true, value: index === FEATURE_OVERRIDE_HISTORY_LIMIT ? null : true,
      reason: "operator-authored-reason", actorId: "retained-actor", changedAt: new Date(START + index).toISOString(),
    }).toSQL();
    return env.D1_DB.prepare(query.sql).bind(...query.params);
  }));
  const before = await snapshot();
  const result = await createApplicationDatabaseInspector().run({ id: "feature-changes", parameters: { key }, locale: "en" });
  expect(result.rows).toHaveLength(FEATURE_OVERRIDE_HISTORY_LIMIT);
  expect(result.rows[0]).toMatchObject({ key, previousValue: true, value: null });
  expect(result.rows[1].value).toBe(true);
  expect(result.truncated).toBe(true);
  const empty = await createApplicationDatabaseInspector().run({ id: "feature-changes", parameters: { key: FEATURE_KEYS[1] }, locale: "en" });
  expect(empty.rows).toEqual([]);
  expect(await snapshot()).toEqual(before);
});

test.each([
  { id: "arbitrary-sql", parameters: {} },
  { id: "scheduled-jobs", parameters: { type: "cms.publish-entry' OR 1=1 --" } },
  { id: "scheduled-jobs", parameters: { from: "2026-11-01T00:00" } },
  { id: "scheduled-jobs", parameters: { from: "not-a-date" } },
  { id: "scheduled-jobs", parameters: { from: new Date(START).toISOString(), until: new Date(START).toISOString() } },
  { id: "scheduled-jobs", parameters: { limit: "101" } },
  { id: "scheduled-jobs", parameters: { limit: "0" } },
  { id: "scheduled-jobs", parameters: { sql: "DELETE FROM scheduled_job" } },
  { id: "billing-balances", parameters: {} },
  { id: "billing-fulfillments", parameters: { workspaceId: "one", status: "invented" } },
  { id: "feature-changes", parameters: { key: "undeclared" } },
])("invalid scenario input is refused: $id $parameters", async (input) => {
  const before = await snapshot();
  await expect(createApplicationDatabaseInspector().run({ ...input, parameters: input.parameters as Record<string, string>, locale: "en" })).rejects.toThrow();
  expect(await snapshot()).toEqual(before);
});

test("empty accounts and SQL-shaped identifiers return no rows", async () => {
  for (const id of ["billing-balances", "billing-fulfillments"]) {
    const result = await createApplicationDatabaseInspector().run({ id, parameters: { workspaceId: "' OR 1=1 --" }, locale: "en" });
    expect(result.rows).toEqual([]);
    expect(result.truncated).toBe(false);
  }
});

function fulfillmentFixture({ target, offset, code }: { target: BillingTarget; offset: number; code: string | null }): typeof billingFulfillmentTable.$inferInsert {
  const effect: GrantEffect = { key: crypto.randomUUID(), target, packageRef: PACKAGE, effect: { id: "credits", kind: "credit_grant", wallet: WALLET,
    amount: 10, schedule: { kind: "payment_once" }, eligibility: "explicit_grant", expiry: { kind: "never" } }, quantity: 1, startsAt: START, anchor: START, expiresAt: null, periodEnd: null,
    sourceId: "source", sourceKind: "admin", actorId: "staff", reason: "original-grant-reason" };
  return { ...targetFields(target), effectKey: effect.key, sourceId: effect.sourceId, sourceKind: effect.sourceKind,
    effectSnapshot: effect, packageId: PACKAGE.id, packageRevision: PACKAGE.revision, effectId: effect.effect.id,
    dueAt: START, expiresAt: null, status: "blocked", grantId: null, code, nextAttemptAt: null, createdAt: START + offset, updatedAt: START + offset };
}

async function snapshot(): Promise<unknown> {
  return env.D1_DB.batch(SNAPSHOT_TABLES.map((table) => env.D1_DB.prepare(`SELECT * FROM "${table}"`))).then((results) => results.map((result) => result.results));
}
