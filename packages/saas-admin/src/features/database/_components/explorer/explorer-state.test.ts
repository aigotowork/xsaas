/** @aiPurpose Verify correlated execution, normalized draft snapshots and bounded local record selection with isolated synthetic executions. */
import { expect, test } from "vitest";
import { DATABASE_EXPLORER_LIMITS } from "@xsaas/saas-server/modules/diagnostics/policy/database-explorer.ts";
import type { DatabaseScenario, DatabaseQueryGraph, DatabaseResultGraph, DatabaseScenarioExecution } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";

import { createExplorerSession, hasChangedParameters, normalizeExplorerParameters, selectResultGraph, transitionExplorerSession } from "./explorer-state";

const queryGraph: DatabaseQueryGraph = { rootOccurrenceId: "team", occurrences: [{ id: "team", entityId: "team", alias: "team", role: "team" }], joins: [], outputs: [], coverage: "complete" };
const scenario: DatabaseScenario = { id: "team-members", title: "Isolated synthetic scenario", description: "", whenToUse: "", resultDescription: "", emptyDescription: "", source: "synthetic", tables: ["team"], parameters: [{ name: "teamId", label: "Team", description: "", type: "text", required: true }] };

test("late success and late failure cannot replace a newer run or its pending state", () => {
  let session = createExplorerSession({ scenario, queryGraph });
  session = transitionExplorerSession({ session, event: { type: "start", requestId: "older", parameters: { teamId: "old-team" } } });
  session = transitionExplorerSession({ session, event: { type: "start", requestId: "newer", parameters: { teamId: "new-team" } } });
  const pending = session;
  session = transitionExplorerSession({ session, event: { type: "complete", requestId: "older", execution: execution({ requestId: "older", teamId: "old-team" }), mismatchError: "mismatch" } });
  expect(session).toBe(pending);
  session = transitionExplorerSession({ session, event: { type: "failure", requestId: "older", error: "old failure" } });
  expect(session).toBe(pending);
  session = transitionExplorerSession({ session, event: { type: "complete", requestId: "newer", execution: execution({ requestId: "newer", teamId: "new-team" }), mismatchError: "mismatch" } });
  expect(session.execution?.run.parameters).toEqual({ teamId: "new-team" });
  expect(session.pendingRequestId).toBeNull();
  const completed = session;
  expect(transitionExplorerSession({ session, event: { type: "complete", requestId: "older", execution: execution({ requestId: "older" }), mismatchError: "mismatch" } })).toBe(completed);
});

test("editing a pending draft preserves the submitted snapshot and saved layout", () => {
  let session = createExplorerSession({ scenario, queryGraph });
  session.positions = { query: { team: { x: 140, y: 90 } } };
  session = transitionExplorerSession({ session, event: { type: "start", requestId: "run", parameters: { teamId: "submitted-team" } } });
  session = transitionExplorerSession({ session, event: { type: "draft", values: { teamId: "next-team" } } });
  expect(session.submittedParameters).toEqual({ teamId: "submitted-team" });
  session = transitionExplorerSession({ session, event: { type: "complete", requestId: "run", execution: execution({ requestId: "run", teamId: "submitted-team" }), mismatchError: "mismatch" } });
  expect(session.draft).toEqual({ teamId: "next-team" });
  expect(session.positions).toEqual({ query: { team: { x: 140, y: 90 } } });
  expect(hasChangedParameters({ draft: session.draft, parameters: session.execution!.run.parameters })).toBe(true);
});

test("failed target attempts preserve the successful execution under its original run identity", () => {
  let session = createExplorerSession({ scenario, queryGraph });
  const success = execution({ requestId: "success" });
  session = transitionExplorerSession({ session, event: { type: "start", requestId: "success", parameters: { teamId: "synthetic-team" } } });
  session = transitionExplorerSession({ session, event: { type: "complete", requestId: "success", execution: success, mismatchError: "mismatch" } });
  session = transitionExplorerSession({ session, event: { type: "start", requestId: "failed", parameters: { teamId: "missing-team" } } });
  const failed = execution({ requestId: "failed" });
  failed.run.status = "failed";
  failed.run.failureCode = "QUERY_FAILED";
  failed.result = null;
  failed.graph = { nodes: [], edges: [], coverage: "unavailable", truncated: false };
  session = transitionExplorerSession({ session, event: { type: "complete", requestId: "failed", execution: failed, mismatchError: "mismatch" } });
  expect(session.execution?.run.id).toBe("synthetic-run-failed");
  expect(session.execution?.result).toBeNull();
  expect(session.lastSuccessfulExecution).toBe(success);
  expect(session.lastSuccessfulExecution?.run.id).toBe("synthetic-run-success");
});

test("plan collection failure retains the current successful records and failed plan evidence", () => {
  let session = createExplorerSession({ scenario, queryGraph });
  const completed = execution({ requestId: "plan-failed" });
  completed.diagnostics.planCoverage = "unavailable";
  completed.diagnostics.plans = [{ statementId: "S1", state: "failed", collectedAt: "2030-01-01T00:00:00Z", nodes: [], raw: [], reason: "synthetic-plan-failure" }];
  session = transitionExplorerSession({ session, event: { type: "start", requestId: "plan-failed", parameters: { teamId: "synthetic-team" } } });
  session = transitionExplorerSession({ session, event: { type: "complete", requestId: "plan-failed", execution: completed, mismatchError: "mismatch" } });
  expect(session.execution?.result?.rows).toEqual([{ teamId: "synthetic-team" }]);
  expect(session.execution?.diagnostics.plans[0].state).toBe("failed");
  expect(session.lastSuccessfulExecution).toBe(completed);
});

test("a response carrying the wrong correlation token is rejected", () => {
  let session = createExplorerSession({ scenario, queryGraph });
  session = transitionExplorerSession({ session, event: { type: "start", requestId: "expected", parameters: {} } });
  session = transitionExplorerSession({ session, event: { type: "complete", requestId: "expected", execution: execution({ requestId: "wrong" }), mismatchError: "Wrong request" } });
  expect(session.execution).toBeNull();
  expect(session.error).toBe("Wrong request");
  expect(session.pendingRequestId).toBeNull();
});

test("equivalent local datetime and server ISO snapshot are not falsely marked stale", () => {
  const timeScenario: DatabaseScenario = { ...scenario, id: "scheduled-jobs", parameters: [{ name: "from", type: "datetime", required: false, label: "From", description: "" }] };
  const draft = normalizeExplorerParameters({ scenario: timeScenario, draft: { from: "2030-06-01T09:45" } });
  const expectedInstant = new Date(2030, 5, 1, 9, 45).toISOString();
  expect(draft).toEqual({ from: expectedInstant });
  expect(hasChangedParameters({ draft: draft!, parameters: { from: expectedInstant } })).toBe(false);
  expect(normalizeExplorerParameters({ scenario: timeScenario, draft: { from: "invalid" } })).toBeNull();
});

test("numeric and omitted optional parameters use the server's canonical transport snapshot", () => {
  const limitedScenario: DatabaseScenario = { ...scenario, parameters: [...scenario.parameters, { name: "limit", type: "number", required: false, label: "Limit", description: "" }] };
  const normalized = normalizeExplorerParameters({ scenario: limitedScenario, draft: { teamId: "synthetic-team", limit: "050" } });
  expect(normalized).toEqual({ teamId: "synthetic-team", limit: "50" });
  expect(hasChangedParameters({ draft: normalized!, parameters: { teamId: "synthetic-team", limit: "50" } })).toBe(false);
});

test("root selection keeps shared records and only edges between visible records", () => {
  const graph: DatabaseResultGraph = {
    nodes: [
      { id: "team", kind: "entity", entityId: "team", occurrenceId: "team", identity: null, label: "Synthetic shared team", cells: {}, resultRowIndices: [0, 1] },
      { id: "member-a", kind: "entity", entityId: "user", occurrenceId: "member", identity: null, label: "Synthetic member A", cells: {}, resultRowIndices: [0] },
      { id: "member-b", kind: "entity", entityId: "user", occurrenceId: "member", identity: null, label: "Synthetic member B", cells: {}, resultRowIndices: [1] },
    ], edges: [{ id: "a", from: "team", to: "member-a", role: "member", schemaRelationId: null }, { id: "b", from: "team", to: "member-b", role: "member", schemaRelationId: null }], coverage: "complete", truncated: false
  };
  const selected = selectResultGraph({ graph, row: 1, expanded: false });
  expect(selected.nodes.map((node) => node.id)).toEqual(["team", "member-b"]);
  expect(selected.edges.map((edge) => edge.id)).toEqual(["b"]);
  expect(selected.hiddenCount).toBe(1);
  expect(selectResultGraph({ graph, row: 1, expanded: true }).nodes.map((node) => node.id)).toEqual(["team", "member-a", "member-b"]);
  expect(graph.nodes).toHaveLength(3);
});

test("local expansion reports nodes beyond the shared rendering budget as collapsed", () => {
  const graph: DatabaseResultGraph = { nodes: Array.from({ length: DATABASE_EXPLORER_LIMITS.nodes + 3 }, (_unused, index) => ({ id: `synthetic-${index}`, kind: "result", entityId: null, occurrenceId: null, identity: null, label: `Synthetic ${index}`, cells: {}, resultRowIndices: [index] })), edges: [], coverage: "complete", truncated: false };
  const selected = selectResultGraph({ graph, row: 0, expanded: true });
  expect(selected.nodes).toHaveLength(DATABASE_EXPLORER_LIMITS.nodes);
  expect(selected.hiddenCount).toBe(3);
  expect(selected.truncated).toBe(true);
});

function execution({ requestId, teamId = "synthetic-team" }: { requestId: string; teamId?: string }): DatabaseScenarioExecution {
  return {
    run: { id: `synthetic-run-${requestId}`, requestId, scenarioId: scenario.id, parameters: { teamId }, startedAt: "2030-01-01T00:00:00Z", completedAt: "2030-01-01T00:00:01Z", scenarioWallMs: 1, status: "completed", failureCode: null, source: "isolated-synthetic-test" },
    result: { columns: [{ key: "teamId", label: "Synthetic team", description: "Isolated fixture" }], rows: [{ teamId }], executedAt: "2030-01-01T00:00:01Z", truncated: false, source: "isolated-synthetic-test" },
    queryGraph, graph: { nodes: [], edges: [], coverage: "complete", truncated: false }, diagnostics: { statements: [], plans: [], metricsCoverage: "unavailable", planCoverage: "not_requested", reasons: [], summary: { observedStatementCount: 0, rowsRead: null, rowsWritten: null, sqlDurationMs: null, returnedSqlRows: null, diagnosticRowsRead: null, diagnosticWallMs: 0 } }
  };
}
