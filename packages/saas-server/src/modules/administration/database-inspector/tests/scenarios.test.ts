/** @aiPurpose Verify execution-envelope semantics and real query construction with explicitly synthetic D1 responses. */
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, expect, test, vi } from "vitest";

import { relations } from "@xsaas/app/db/schema.ts";
import { createDatabaseInspectorRepo } from "@xsaas/saas-server/modules/diagnostics/repository/index.ts";
import { SCHEDULED_JOB_TYPES } from "@xsaas/saas-server/modules/scheduler/jobs.ts";
import { FEATURE_OVERRIDE_HISTORY_LIMIT } from "@xsaas/app/config/features/contracts.ts";

import { getMessages, translateMessage } from "@xsaas/i18n/translator.ts";
import { clientAdminDatabaseScenariosMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createDatabaseInspector, type DatabaseDomainReads } from "../index";

vi.mock("server-only", () => ({}));
const domains: DatabaseDomainReads = { balances: vi.fn(), fulfillments: vi.fn(), featureChanges: vi.fn() };
const clock = { now: () => new Date("2026-11-02T00:00:00Z"), monotonic: () => performance.now(), createId: () => "run-fixture" };

beforeEach(() => {
  vi.resetAllMocks();
});

test("synthetic runtime fixture: team data and metrics come from one target call, then separately billed EQP", async () => {
  const fixture = runtimeFixture();
  const execution = await fixture.inspector.explore({ id: "team-members", parameters: { teamId: "team-fixture", limit: "1" },
    locale: "en", requestId: "request-fixture", diagnostics: "metrics-and-plan" });
  expect(execution.run).toMatchObject({ requestId: "request-fixture", status: "completed", failureCode: null });
  expect(execution.result?.rows[0]).toMatchObject({ membershipId: "membership-1", isActive: false, inviterUserId: null });
  expect(execution.graph.nodes.filter((node) => node.occurrenceId === "inviter-user")).toHaveLength(0);
  expect(fixture.prepare).toHaveBeenCalledTimes(2);
  const target = execution.diagnostics.statements[0];
  expect(target.sql).toContain('as "memberUserId"');
  expect(target.sql).toContain('as "inviterUserId"');
  expect(target.sql).not.toMatch(/password|session|secret/i);
  expect(target.parameters).toEqual(["team-fixture", 2]);
  expect(execution.result?.queries?.[0]).toEqual({ sql: target.sql, parameters: target.parameters });
  expect(execution.diagnostics).toMatchObject({ metricsCoverage: "complete", planCoverage: "complete",
    summary: { observedStatementCount: 1, rowsRead: 17, returnedSqlRows: 1, diagnosticRowsRead: 1 } });
  expect(fixture.prepare.mock.calls.filter(([sql]) => !sql.startsWith("EXPLAIN QUERY PLAN "))).toHaveLength(1);
});

test("synthetic runtime fixture: plan failure retains data, target failure retains the failed attempt without private exception text", async () => {
  const planFailure = runtimeFixture({ failPlan: true });
  const planExecution = await planFailure.inspector.explore({ id: "team-members", parameters: { teamId: "team-fixture" },
    locale: "en", requestId: "plan-failure", diagnostics: "metrics-and-plan" });
  expect(planExecution.run.status).toBe("completed");
  expect(planExecution.result?.rows).toHaveLength(1);
  expect(planExecution.diagnostics.metricsCoverage).toBe("complete");
  expect(planExecution.diagnostics.plans[0]).toMatchObject({ state: "failed", reason: "PLAN_FAILED" });
  const targetFailure = runtimeFixture({ failTarget: true });
  const failed = await targetFailure.inspector.explore({ id: "team-members", parameters: { teamId: "team-fixture" },
    locale: "en", requestId: "target-failure", diagnostics: "metrics-and-plan" });
  expect(failed.run).toMatchObject({ requestId: "target-failure", status: "failed", failureCode: "QUERY_FAILED" });
  expect(failed.result).toBeNull();
  expect(failed.diagnostics.statements).toHaveLength(1);
  expect(failed.diagnostics.summary.rowsRead).toBeNull();
  expect(targetFailure.prepare).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(failed)).not.toContain("private-database-error");
});

test("synthetic runtime fixture: scheduled job codecs and probe-row truncation match the old result contract", async () => {
  const row = { id: "job-1", type: Object.values(SCHEDULED_JOB_TYPES)[0], dedupeKey: "dedupe", runAt: 1, createdAt: 2, updatedAt: 3 };
  const fixture = runtimeFixture({ rows: [row, { ...row, id: "job-2" }] });
  const legacy = await fixture.inspector.run({ id: "scheduled-jobs", parameters: { limit: "1" }, locale: "en" });
  expect(legacy.rows).toEqual([{ ...row, runAt: new Date(1000).toISOString(), createdAt: new Date(2000).toISOString(), updatedAt: new Date(3000).toISOString() }]);
  expect(legacy.truncated).toBe(true);
  expect(fixture.prepare).toHaveBeenCalledTimes(1);
  const execution = await fixture.inspector.explore({ id: "scheduled-jobs", parameters: { limit: "1" }, locale: "en",
    requestId: "scheduled-fixture", diagnostics: "metrics" });
  expect(execution.result?.rows).toEqual(legacy.rows);
  expect(execution.diagnostics.summary.returnedSqlRows).toBe(2);
  expect(execution.diagnostics.plans).toEqual([]);
  expect(execution.diagnostics.planCoverage).toBe("not_requested");
});

test("scheduled-job datetime snapshots round-trip as canonical transport instants", async () => {
  const fixture = runtimeFixture({ rows: [] });
  const parameters = { from: "2026-01-01T03:00:00+03:00", until: "2026-01-02T00:00:00Z", limit: "10" };
  const execution = await fixture.inspector.explore({ id: "scheduled-jobs", parameters, locale: "en",
    requestId: "datetime-fixture", diagnostics: "metrics" });
  expect(execution.run.parameters).toEqual({ from: "2026-01-01T00:00:00.000Z", until: "2026-01-02T00:00:00.000Z", limit: "10" });
  expect(execution.result?.queries?.[0].parameters.slice(0, 2)).toEqual([Date.parse(parameters.from) / 1000, Date.parse(parameters.until) / 1000]);
});

test("injected domain reads retain their output and explicitly unavailable metrics", async () => {
  const fixture = runtimeFixture();
  vi.mocked(domains.balances).mockResolvedValue({ rows: [{ kind: "credit", available: 10, periodStart: new Date(1000).toISOString(), nextExpiry: null }], truncated: false });
  vi.mocked(domains.fulfillments).mockResolvedValue({ rows: [], truncated: true });
  vi.mocked(domains.featureChanges).mockResolvedValue({ rows: Array.from({ length: FEATURE_OVERRIDE_HISTORY_LIMIT }, () => ({ key: "fixture-key", value: true })), truncated: true });
  const balance = await fixture.inspector.explore({ id: "billing-balances", parameters: { workspaceId: "workspace-fixture" }, locale: "en", requestId: "balance", diagnostics: "metrics-and-plan" });
  expect(balance.result?.rows[0]).toMatchObject({ available: 10, periodStart: new Date(1000).toISOString(), nextExpiry: null });
  expect(balance.graph.nodes[0].kind).toBe("computed");
  expect(balance.diagnostics).toMatchObject({ metricsCoverage: "unavailable", planCoverage: "unavailable", summary: { rowsRead: null, observedStatementCount: 0 } });
  expect(domains.balances).toHaveBeenCalledExactlyOnceWith({ workspaceId: "workspace-fixture" });
  const fulfillment = await fixture.inspector.run({ id: "billing-fulfillments", parameters: { workspaceId: "workspace-fixture" }, locale: "en" });
  expect(fulfillment.truncated).toBe(true);
  expect(domains.fulfillments).toHaveBeenCalledExactlyOnceWith({ workspaceId: "workspace-fixture" });
  const history = await fixture.inspector.run({ id: "feature-changes", parameters: {}, locale: "en" });
  expect(history.truncated).toBe(true);
  expect(history.rows).toHaveLength(FEATURE_OVERRIDE_HISTORY_LIMIT);
  expect(domains.featureChanges).toHaveBeenCalledTimes(1);
  expect(fixture.prepare).not.toHaveBeenCalled();
});

test("directory includes the shared team query and invalid team parameters stop before storage", async () => {
  const messages = await getMessages({ locale: "en", module: clientAdminDatabaseScenariosMessages });
  expect((await runtimeFixture().inspector.list({ locale: "en" })).find((scenario) => scenario.id === "team-members"))
    .toMatchObject({ title: messages["team-members"].title(), tables: ["team", "team_membership", "user"],
      parameters: [expect.objectContaining({ name: "teamId", required: true, label: messages.parameters.teamId.label() }), expect.objectContaining({ name: "limit" })] });
  const fixture = runtimeFixture();
  await expect(fixture.inspector.explore({ id: "team-members", parameters: {}, locale: "en", requestId: "invalid", diagnostics: "metrics" })).rejects.toThrow();
  expect(fixture.prepare).not.toHaveBeenCalled();
});

test("construction and rejected parameters do not acquire a repository", async () => {
  let acquisitions = 0;
  const inspector = createDatabaseInspector({
    get repo(): never {
      acquisitions += 1;
      throw new Error("unexpected-repository-acquisition");
    },
    domains, clock,
    translate: async ({ locale }) => (key) => translateMessage({ locale, key: `Client.Admin.DatabaseScenarios.${key}` }),
  });
  expect(acquisitions).toBe(0);
  await expect(inspector.explore({ id: "team-members", parameters: {}, locale: "en", requestId: "invalid", diagnostics: "metrics" })).rejects.toThrow();
  expect(acquisitions).toBe(0);
});

test("trusted run identity and wall time stay separate from monotonic duration", async () => {
  const instants = ["2026-11-02T01:00:00Z", "2026-11-02T01:00:01Z", "2026-11-02T01:00:02Z"];
  const now = vi.fn(() => new Date(instants.shift() ?? "2026-11-02T01:00:02Z"));
  const monotonic = vi.fn().mockReturnValueOnce(100).mockReturnValueOnce(107);
  const repo = createDatabaseInspectorRepo({ database() { throw new Error("Unexpected database acquisition."); }, clock });
  vi.spyOn(repo, "collect");
  const inspector = createDatabaseInspector({ repo, domains: { ...domains, featureChanges: async () => ({ rows: [], truncated: false }) },
    clock: { now, monotonic, createId: () => "trusted-run" },
    translate: async ({ locale }) => (key) => translateMessage({ locale, key: `Client.Admin.DatabaseScenarios.${key}` }) });
  const execution = await inspector.explore({ id: "feature-changes", parameters: {}, locale: "en", requestId: "original-request", diagnostics: "metrics-and-plan" });
  expect(execution.run).toMatchObject({ id: "trusted-run", requestId: "original-request", scenarioWallMs: 7,
    startedAt: "2026-11-02T01:00:00.000Z", completedAt: "2026-11-02T01:00:02.000Z" });
  expect(execution.result?.executedAt).toBe("2026-11-02T01:00:01.000Z");
  expect(repo.queries.length).toBeGreaterThan(0);
  expect(repo.collect).not.toHaveBeenCalled();
});

function runtimeFixture({ failPlan = false, failTarget = false, rows = [{ teamId: "team-fixture", teamName: "Fixture", membershipId: "membership-1",
  membershipTeamId: "team-fixture", membershipUserId: "user-1", membershipInvitedBy: null, isActive: 0, roleId: "member",
  memberUserId: "user-1", memberEmail: "member@example.com", inviterUserId: null, inviterEmail: null }] }: {
  failPlan?: boolean;
  failTarget?: boolean;
  rows?: Record<string, unknown>[];
} = {}) {
  const prepare = vi.fn((sql: string) => {
    const statement = { bind: vi.fn(), all: vi.fn(), first: vi.fn(), raw: vi.fn(), run: vi.fn() };
    statement.bind.mockReturnValue(statement);
    const plan = sql.startsWith("EXPLAIN QUERY PLAN ");
    if (plan ? failPlan : failTarget) {
      statement.all.mockRejectedValue(new Error("private-database-error"));
    } else {
      statement.all.mockResolvedValue({ success: true, results: plan ? [{ id: 1, parent: 0, notused: 0, detail: "SCAN member_user" }] : rows,
        meta: { rows_read: plan ? 1 : 17, rows_written: 0, duration: 2, total_attempts: 1 } });
    }
    return statement;
  });
  const database = drizzle({ prepare, batch: vi.fn(), getBookmark: () => null }, { relations });
  return { database, prepare, inspector: createDatabaseInspector({ repo: createDatabaseInspectorRepo({ database, clock }), domains, clock,
    translate: async ({ locale }) => (key) => translateMessage({ locale, key: `Client.Admin.DatabaseScenarios.${key}` }) }) };
}
