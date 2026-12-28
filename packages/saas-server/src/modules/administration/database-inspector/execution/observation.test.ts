/** @aiPurpose Pin single-read decoding, metrics accounting and conservative plan interpretation with labeled fixtures. */
import { getTableColumns } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { expect, test, vi } from "vitest";

import { DATABASE_EXPLORER_LIMITS } from "@xsaas/saas-server/modules/diagnostics/policy/database-explorer.ts";
import { getDatabaseScenarioQueryGraph } from "../tests/catalog-fixture";
import type { DatabaseObservation } from "../model";
import { readObservedSelect, collectDatabasePlans } from "@xsaas/saas-server/modules/diagnostics/repository/index.ts";
import { parseDatabaseQueryPlan } from "./plan";
import { summarizeDatabaseExecution } from "./summary";

vi.mock("server-only", () => ({}));

const clock = { now: () => new Date("2026-11-02T00:00:00Z"), monotonic: () => performance.now(), createId: () => "run-fixture" };

const table = sqliteTable("fixture", {
  id: text(), date: integer({ mode: "timestamp" }), json: text({ mode: "json" }), active: integer({ mode: "boolean" }), absent: text(),
});

test("synthetic D1 fixture: one all call supplies data and meta with native column codecs", async () => {
  const { database, statement } = bindingFixture();
  const observation = newObservation();
  const read = await readObservedSelect({ database, observation, clock, select: {
    query: { toSQL: () => ({ sql: "select fixture columns", params: ["scope"] }) }, columns: getTableColumns(table),
  }, source: "fixture", occurrenceIds: ["fixture"], queryStepId: "simple" });
  expect(statement.all).toHaveBeenCalledTimes(1);
  expect(statement.bind).toHaveBeenCalledWith("scope");
  expect(read.rows).toEqual([{ id: "row-1", date: new Date(1000).toISOString(), json: '{"a":true}', active: false, absent: null }]);
  expect(observation.statements[0]).toMatchObject({ rowsRead: 17, rowsWritten: 0, returnedSqlRows: 1,
    attempts: 3, counterScope: "last_engine_attempt", sqlDurationMs: 2, sqlDurationSource: "timings" });
  const diagnostic = { ...observation.statements[0], id: "diagnostic", purpose: "diagnostic" as const, rowsRead: 7 };
  observation.statements.push(diagnostic);
  const summary = summarizeDatabaseExecution({ observation, plans: [], planRequested: false, instrumented: true });
  expect(summary.summary).toMatchObject({ observedStatementCount: 1, rowsRead: 17, diagnosticRowsRead: 7, sqlDurationMs: 2 });
  expect(summary.planCoverage).toBe("not_requested");
});

test("synthetic missing meta stays unknown, and duration is used only when timings are absent", async () => {
  const { database, statement } = bindingFixture();
  const observation = newObservation();
  vi.mocked(statement.all).mockResolvedValueOnce({ success: true, results: [], meta: { duration: 9 } });
  await readObservedSelect({ database, observation, clock, select: { query: { toSQL: () => ({ sql: "select id", params: [] }) }, columns: {} },
    source: "fixture", occurrenceIds: [], queryStepId: "missing-meta" });
  expect(observation.statements[0]).toMatchObject({ sqlDurationMs: 9, sqlDurationSource: "duration", rowsRead: null, rowsWritten: null, attempts: null });
  const summary = summarizeDatabaseExecution({ observation, plans: [], planRequested: true, instrumented: true });
  expect(summary.metricsCoverage).toBe("partial");
  expect(summary.summary.rowsRead).toBeNull();
  expect(summary.summary.diagnosticRowsRead).toBeNull();
  expect(summary.planCoverage).toBe("unavailable");
});

test("unobserved authoritative service reads cannot claim zero cost or complete coverage", () => {
  const result = summarizeDatabaseExecution({ observation: newObservation(), plans: [], planRequested: true, instrumented: false });
  expect(result.metricsCoverage).toBe("unavailable");
  expect(result.summary.rowsRead).toBeNull();
  expect(result.summary.sqlDurationMs).toBeNull();
  expect(result.reasons).toContain("AUTHORITATIVE_SERVICE_NOT_INSTRUMENTED");
});

test("synthetic failed D1 attempt is retained without inventing counters or exposing its exception", async () => {
  const { database, statement } = bindingFixture();
  const observation = newObservation();
  vi.mocked(statement.all).mockRejectedValueOnce(new Error("storage failure"));
  await expect(readObservedSelect({ database, observation, clock, select: { query: { toSQL: () => ({ sql: "select id", params: [] }) }, columns: {} },
    source: "fixture", occurrenceIds: [], queryStepId: "failed" })).rejects.toThrow("storage failure");
  expect(observation.statements[0]).toMatchObject({ rowsRead: null, returnedSqlRows: null, sqlDurationMs: null, counterScope: "unavailable" });
});

test("SQLite plan fixture preserves raw evidence, parent links, alias roles and covering indexes", () => {
  const queryGraph = getDatabaseScenarioQueryGraph({ id: "team-members" });
  const statement = targetStatement();
  const rows = [
    { id: 1, parent: 0, notused: 0, detail: "SEARCH member_user USING COVERING INDEX user_email_unique (id=?)" },
    { id: 2, parent: 1, notused: 0, detail: "SCAN inviter_user" },
    { id: 3, parent: 0, notused: 0, detail: "USE TEMP B-TREE FOR ORDER BY" },
  ];
  const plan = parseDatabaseQueryPlan({ statement, queryGraph, rows, collectedAt: "fixture" });
  expect(plan.raw).toEqual(rows);
  expect(plan.state).toBe("complete");
  expect(plan.nodes[0]).toMatchObject({ kind: "search", occurrenceId: "member-user", mapping: "matched", covering: true, indexName: "user_email_unique" });
  expect(plan.nodes[1]).toMatchObject({ kind: "scan", occurrenceId: "inviter-user", parentId: "statement-1:plan:1" });
  expect(plan.nodes[2].kind).toBe("temp_btree");
});

test("ambiguous and unknown SQLite plan formats never guess an entity and respect node budgets", () => {
  const rows = [
    { id: 1, parent: 0, notused: 0, detail: "SCAN user" },
    { id: 2, parent: 0, notused: 0, detail: "future engine format" },
  ];
  const statement = targetStatement();
  const queryGraph = getDatabaseScenarioQueryGraph({ id: "team-members" });
  const plan = parseDatabaseQueryPlan({ statement, queryGraph, rows, collectedAt: "fixture" });
  expect(plan.nodes[0]).toMatchObject({ mapping: "ambiguous", occurrenceId: null });
  expect(plan.nodes[1]).toMatchObject({ kind: "other", mapping: "unmapped", occurrenceId: null });
  expect(plan.state).toBe("partial");
  const bounded = parseDatabaseQueryPlan({ statement, queryGraph, rows, collectedAt: "fixture", limit: 1 });
  expect(bounded.raw).toHaveLength(1);
  expect(bounded.reason).toBe("OBSERVATION_BUDGET_EXCEEDED");
});

test("diagnostic failure retains target data metrics and uses the exact SQL and parameters without replay", async () => {
  const { database, statement } = bindingFixture();
  const target = targetStatement();
  const observation = { ...newObservation(), statements: [target] };
  vi.mocked(statement.all).mockRejectedValueOnce(new Error("sensitive EQP failure"));
  const plans = await collectDatabasePlans({ database, observation, clock, queryGraph: getDatabaseScenarioQueryGraph({ id: "team-members" }) });
  expect(database.prepare).toHaveBeenCalledExactlyOnceWith(`EXPLAIN QUERY PLAN ${target.sql}`);
  expect(statement.bind).toHaveBeenCalledWith(...target.parameters);
  expect(plans[0]).toMatchObject({ state: "failed", reason: "PLAN_FAILED", raw: [] });
  expect(observation.statements).toHaveLength(2);
  expect(observation.statements[1].purpose).toBe("diagnostic");
});

test("observation budget does not alter the number of target reads", async () => {
  const { database, statement } = bindingFixture();
  const observation = { ...newObservation(), statements: Array.from({ length: DATABASE_EXPLORER_LIMITS.statements }, targetStatement) };
  await readObservedSelect({ database, observation, clock, select: { query: { toSQL: () => ({ sql: "select id", params: [] }) }, columns: {} },
    source: "fixture", occurrenceIds: [], queryStepId: "over-budget" });
  expect(statement.all).toHaveBeenCalledTimes(1);
  expect(observation.statements).toHaveLength(DATABASE_EXPLORER_LIMITS.statements);
  expect(observation.exceededBudget).toBe(true);
  expect(observation.targetBudgetExceeded).toBe(true);
});

test("target metrics remain complete when only plan observation exceeds its budget", () => {
  const observation: DatabaseObservation = { ...newObservation(), statements: [targetStatement()], exceededBudget: true };
  const result = summarizeDatabaseExecution({ observation, instrumented: true, planRequested: true,
    plans: [{ statementId: "statement-1", state: "partial", collectedAt: "fixture", nodes: [], raw: [], reason: "OBSERVATION_BUDGET_EXCEEDED" }] });
  expect(result.metricsCoverage).toBe("complete");
  expect(result.planCoverage).toBe("partial");
  expect(result.reasons).toContain("OBSERVATION_BUDGET_EXCEEDED");
});

function newObservation(): DatabaseObservation {
  return { startedAt: performance.now(), statements: [], exceededBudget: false };
}

function targetStatement() {
  return { id: "statement-1", queryStepId: "team-members", purpose: "scenario" as const, source: "fixture", sql: "select joined columns where team = ?", parameters: ["team-fixture"],
    occurrenceIds: ["team", "membership", "member-user", "inviter-user"], startedOffsetMs: 0, bindingWallMs: 5, sqlDurationMs: 2,
    sqlDurationSource: "timings" as const, rowsRead: 17, rowsWritten: 0, returnedSqlRows: 1, attempts: 3, counterScope: "last_engine_attempt" as const };
}

function bindingFixture() {
  const statement = { bind: vi.fn(), all: vi.fn(), first: vi.fn(), raw: vi.fn(), run: vi.fn() };
  statement.bind.mockReturnValue(statement);
  statement.all.mockResolvedValue({ success: true, results: [{ id: "row-1", date: 1, json: '{"a":true}', active: 0, absent: null }],
    meta: { rows_read: 17, rows_written: 0, timings: { sql_duration_ms: 2 }, duration: 99, total_attempts: 3 } });
  return { database: { prepare: vi.fn(() => statement) }, statement };
}
