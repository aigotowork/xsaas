/** @aiPurpose Check role-specific record identity, true row links and graph truncation independently of I/O. */
import { expect, test } from "vitest";

import { DATABASE_EXPLORER_LIMITS } from "@xsaas/saas-server/modules/diagnostics/policy/database-explorer.ts";
import type { DatabaseCell, DatabaseScenarioResult } from "../contracts";
import { getDatabaseScenarioQueryGraph } from "../tests/catalog-fixture";
import { getDatabaseResultGraph } from "./result-graph";

test("one user can be member and inviter while repeated inviter records deduplicate within their role", () => {
  const rows = [membership({ membershipId: "first", memberId: "user-1", inviterId: "user-1" }),
    membership({ membershipId: "second", memberId: "user-2", inviterId: "user-1" }),
    membership({ membershipId: "third", memberId: "user-3", inviterId: null })];
  const graph = teamGraph(rows);
  expect(graph.coverage).toBe("complete");
  expect(graph.nodes.filter((node) => node.occurrenceId === "team")).toHaveLength(1);
  expect(graph.nodes.find((node) => node.occurrenceId === "team")?.resultRowIndices).toEqual([0, 1, 2]);
  expect(graph.nodes.filter((node) => node.occurrenceId === "inviter-user")).toHaveLength(1);
  const inviter = graph.nodes.find((node) => node.occurrenceId === "inviter-user");
  const member = graph.nodes.find((node) => node.occurrenceId === "member-user" && node.cells.id === "user-1");
  expect(inviter?.id).not.toBe(member?.id);
  expect(inviter?.identity).toEqual({ columns: ["id"], values: ["user-1"] });
  expect(inviter?.resultRowIndices).toEqual([0, 1]);
  expect(graph.edges.filter((edge) => edge.role === "membership-inviter")).toHaveLength(2);
  expect(graph.nodes.every((node) => node.identity?.values[0] !== null)).toBe(true);
});

test("graph budget preserves actual row indices and never creates dangling edges", () => {
  const rows = Array.from({ length: 100 }, (_, index) => membership({ membershipId: `m-${index}`, memberId: `u-${index}`, inviterId: null }));
  const graph = teamGraph(rows);
  expect(graph.truncated).toBe(true);
  expect(graph.coverage).toBe("partial");
  expect(graph.nodes).toHaveLength(DATABASE_EXPLORER_LIMITS.nodes);
  const ids = new Set(graph.nodes.map((node) => node.id));
  expect(graph.edges.every((edge) => ids.has(edge.from) && ids.has(edge.to))).toBe(true);
  expect(graph.nodes.find((node) => node.occurrenceId === "team")?.resultRowIndices).toHaveLength(rows.length);
});

test("computed and legacy service rows never pretend to be database entities", () => {
  for (const id of ["billing-balances", "billing-fulfillments", "feature-changes"]) {
    const graph = getDatabaseResultGraph({ id, result: scenarioResult([{ id: "row-1", available: 5 }]), queryGraph: getDatabaseScenarioQueryGraph({ id }) });
    expect(graph.coverage).toBe("partial");
    expect(graph.nodes[0]).toMatchObject({ kind: id === "billing-balances" ? "computed" : "result", identity: null, entityId: null, resultRowIndices: [0] });
  }
});

test("unprojected identities retain partial results rather than inventing complete entity coverage", () => {
  const queryGraph = getDatabaseScenarioQueryGraph({ id: "team-members" });
  queryGraph.outputs = queryGraph.outputs.filter((output) => output.key !== "membershipId");
  const result = scenarioResult([membership({ membershipId: "missing", memberId: "member", inviterId: null })]);
  const graph = getDatabaseResultGraph({ id: "team-members", queryGraph, result });
  expect(graph.coverage).toBe("partial");
  expect(graph.nodes.some((node) => node.occurrenceId === "membership")).toBe(false);
  queryGraph.outputs = queryGraph.outputs.filter((output) => !output.key.endsWith("Id"));
  const unidentifiable = getDatabaseResultGraph({ id: "team-members", queryGraph, result });
  expect(unidentifiable.coverage).toBe("partial");
  expect(unidentifiable.nodes[0]).toMatchObject({ kind: "result", identity: null });
});

function teamGraph(rows: Record<string, DatabaseCell>[]) {
  return getDatabaseResultGraph({ id: "team-members", result: scenarioResult(rows), queryGraph: getDatabaseScenarioQueryGraph({ id: "team-members" }) });
}

function scenarioResult(rows: Record<string, DatabaseCell>[]): DatabaseScenarioResult {
  return { columns: [], rows, source: "fixture", executedAt: "fixture", truncated: false };
}

function membership({ membershipId, memberId, inviterId }: { membershipId: string; memberId: string; inviterId: string | null }): Record<string, DatabaseCell> {
  return { teamId: "team", teamName: "Fixture", membershipId, membershipTeamId: "team", membershipUserId: memberId, membershipInvitedBy: inviterId,
    isActive: true, roleId: "member", memberUserId: memberId, memberEmail: `${memberId}@example.com`, inviterUserId: inviterId, inviterEmail: inviterId === null ? null : `${inviterId}@example.com` };
}
