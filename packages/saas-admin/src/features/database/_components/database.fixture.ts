/** @aiPurpose Supply bounded, synthetic membership projections and statement evidence without loading D1. */
import { fn } from "storybook/test";
import type { DatabaseScenario, DatabaseScenarioResult, DatabaseSchemaGraph, DatabaseQueryGraph, DatabaseScenarioExecution } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";
import { getDatabaseResultGraph } from "@xsaas/saas-server/modules/administration/database-inspector/graphs/result-graph.ts";
import { DATABASE_SCENARIO_DEFAULT_ROWS, DATABASE_SCENARIO_MAX_ROWS } from "@xsaas/saas-server/modules/diagnostics/schemas/query-input.ts";
import { teamMembersInput } from "@xsaas/saas-server/modules/diagnostics/schemas/query-inputs/teams.ts";

const executedAt = "2026-04-10T12:00:00.000Z";
const source = "src/repo/teams/members-query.ts";

export const databaseScenarioFixture: DatabaseScenario = {
  id: teamMembersInput.id, title: "Workspace membership inspection", description: "Synthetic membership rows for a bounded workspace query.",
  whenToUse: "Inspect membership records and their workspace.", resultDescription: "One row per synthetic membership.",
  emptyDescription: "No membership records match this workspace.", source, tables: ["team", "team_membership"],
  parameters: [
    { name: "teamId", label: "Workspace ID", description: "Synthetic workspace identifier.", type: "text", required: true, maxLength: 255, defaultValue: "team-fixture" },
    { name: "limit", label: "Row limit", description: "Bound the returned projection.", type: "number", required: false, defaultValue: String(DATABASE_SCENARIO_DEFAULT_ROWS), minimum: 1, maximum: DATABASE_SCENARIO_MAX_ROWS },
  ],
};

export const databaseSchemaFixture: DatabaseSchemaGraph = {
  entities: [
    { id: "team", name: "team", label: "Workspace", description: "Synthetic workspace metadata.", lifecycle: "Retained workspace record.", source,
      keys: [{ name: "team_pk", kind: "primary", columns: ["id"], conditional: false }], columns: [
        { name: "id", label: "Workspace ID", description: "Workspace identity.", dataType: "text", primaryKey: true, nullable: false },
        { name: "name", label: "Workspace name", description: "Staff-visible workspace name.", dataType: "text", primaryKey: false, nullable: false },
      ] },
    { id: "team_membership", name: "team_membership", label: "Membership", description: "Synthetic workspace membership.", lifecycle: "Active and inactive records remain inspectable.", source,
      keys: [{ name: "membership_pk", kind: "primary", columns: ["id"], conditional: false }], columns: [
        { name: "id", label: "Membership ID", description: "Membership identity.", dataType: "text", primaryKey: true, nullable: false },
        { name: "teamId", label: "Workspace ID", description: "Owning workspace.", dataType: "text", primaryKey: false, nullable: false, references: "team.id" },
        { name: "isActive", label: "Active", description: "Stored membership activation flag.", dataType: "integer", primaryKey: false, nullable: false },
      ] },
  ],
  relations: [{ id: "team-memberships", role: "memberships", fromEntityId: "team_membership", fromColumns: ["teamId"], toEntityId: "team", toColumns: ["id"], toPerFrom: { min: 1, max: 1 }, fromPerTo: { min: 0, max: "many" }, evidence: ["dictionary"] }],
};

// This intentionally partial projection omits user/inviter roles from the full native query.
export const databaseQueryFixture: DatabaseQueryGraph = {
  rootOccurrenceId: "team", coverage: "partial",
  occurrences: [{ id: "team", entityId: "team", alias: "team", role: "team", identityColumns: ["id"] }, { id: "membership", entityId: "team_membership", alias: "team_membership", role: "membership", identityColumns: ["id"] }],
  joins: [{ id: "team-memberships", fromOccurrenceId: "team", toOccurrenceId: "membership", type: "inner", fieldPairs: [{ from: "id", to: "teamId" }], schemaRelationId: "team-memberships" }],
  outputs: [
    { key: "teamId", kind: "column", sources: [{ occurrenceId: "team", column: "id" }] },
    { key: "teamName", kind: "column", sources: [{ occurrenceId: "team", column: "name" }] },
    { key: "membershipId", kind: "column", sources: [{ occurrenceId: "membership", column: "id" }] },
    { key: "isActive", kind: "column", sources: [{ occurrenceId: "membership", column: "isActive" }] },
  ],
  conditions: [{ sql: "team.id = ?", sources: [{ occurrenceId: "team", column: "id" }] }],
};

export const databaseResultFixture: DatabaseScenarioResult = {
  source, executedAt, truncated: false,
  columns: [
    { key: "teamName", label: "Workspace", description: "Synthetic workspace name." },
    { key: "membershipId", label: "Membership ID", description: "Synthetic membership identity." },
    { key: "isActive", label: "Active", description: "Stored boolean activation flag." },
    { key: "note", label: "Note", description: "An absent optional annotation remains NULL." },
  ],
  rows: [
    { teamId: "team-fixture", teamName: "Workspace fixture", membershipId: "membership-active", isActive: true, note: null },
    { teamId: "team-fixture", teamName: "Workspace fixture", membershipId: "membership-inactive", isActive: false, note: "Paused for review" },
  ],
  queries: [{ sql: "SELECT team.id, team.name, team_membership.id, team_membership.isActive FROM team JOIN team_membership ON team.id = team_membership.teamId WHERE team.id = ? LIMIT ?", parameters: ["team-fixture", DATABASE_SCENARIO_DEFAULT_ROWS] }],
};

export const databaseExecutionFixture: DatabaseScenarioExecution = {
  run: { id: "run-fixture", requestId: "request-fixture", scenarioId: databaseScenarioFixture.id, parameters: { teamId: "team-fixture", limit: String(DATABASE_SCENARIO_DEFAULT_ROWS) }, startedAt: executedAt, completedAt: executedAt, scenarioWallMs: 12, status: "completed", failureCode: null, source },
  result: databaseResultFixture, queryGraph: databaseQueryFixture,
  graph: getDatabaseResultGraph({ id: databaseScenarioFixture.id, result: databaseResultFixture, queryGraph: databaseQueryFixture }),
  diagnostics: {
    metricsCoverage: "partial", planCoverage: "partial", reasons: ["synthetic_partial_projection"],
    statements: [{ id: "statement-fixture", queryStepId: databaseScenarioFixture.id, purpose: "scenario", source, sql: databaseResultFixture.queries?.[0].sql ?? "", parameters: ["team-fixture", DATABASE_SCENARIO_DEFAULT_ROWS], occurrenceIds: ["team", "membership"], startedOffsetMs: 0, bindingWallMs: 8, sqlDurationMs: null, sqlDurationSource: "unavailable", rowsRead: 2, rowsWritten: 0, returnedSqlRows: 2, attempts: 1, counterScope: "last_engine_attempt" }],
    plans: [{ statementId: "statement-fixture", state: "partial", collectedAt: executedAt, reason: "synthetic_partial_plan", raw: [{ id: 1, parent: 0, notused: 0, detail: "SEARCH team USING INDEX team_pk (id=?)" }], nodes: [{ id: "plan-fixture", parentId: null, statementId: "statement-fixture", kind: "search", occurrenceId: "team", mapping: "matched", indexName: "team_pk", covering: false, detail: "SEARCH team USING INDEX team_pk (id=?)" }] }],
    summary: { observedStatementCount: 1, rowsRead: 2, rowsWritten: 0, sqlDurationMs: null, returnedSqlRows: 2, diagnosticRowsRead: null, diagnosticWallMs: 1 },
  },
};

export const databaseFetchFixture = fn<typeof fetch>();

/** @aiPurpose Bound scenario HTTP to in-memory results and correlate explorer request IDs. @aiUsage Install in story beforeEach and return its cleanup; all other fetch calls are refused. */
export function installDatabaseTransport({ fail = false }: { fail?: boolean } = {}) {
  const original = globalThis.fetch;
  databaseFetchFixture.mockReset().mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    const pathname = new URL(request.url).pathname;
    if (!["/api/browser/database/scenarios", "/api/browser/database/explore"].includes(pathname)) {
      throw new Error(`Scene refused unexpected fetch: ${pathname}`);
    }
    if (fail) {
      return Response.json({ code: "SERVICE_UNAVAILABLE", message: "fixture_unavailable" }, { status: 503 });
    }
    if (pathname.endsWith("/scenarios")) {
      return Response.json(databaseResultFixture);
    }
    const body: unknown = await request.json();
    const requestId = body && typeof body === "object" && "requestId" in body && typeof body.requestId === "string" ? body.requestId : "fixture-missing-request-id";
    return Response.json({ ...databaseExecutionFixture, run: { ...databaseExecutionFixture.run, requestId } });
  });
  globalThis.fetch = databaseFetchFixture;
  return () => {
    globalThis.fetch = original;
  };
}
