/** @aiPurpose Preserve existing scenario parameter semantics while admitting the bounded membership scenario. */
import { expect, test } from "vitest";

import { databaseExplorerRequestSchema } from "./database-explorer.schema.ts";
import { DATABASE_SCENARIO_MAX_ROWS, databaseScenarioRequestSchema, parseDatabaseScenarioParameters } from "./database-scenario.schema.ts";

test("legacy scenario envelope remains unchanged while the explorer requires bounded correlation and diagnostics", () => {
  const legacy = { id: "scheduled-jobs", parameters: {} };
  expect(databaseScenarioRequestSchema.parse(legacy)).toEqual(legacy);
  expect(databaseExplorerRequestSchema.safeParse(legacy).success).toBe(false);
  expect(databaseExplorerRequestSchema.parse({ ...legacy, requestId: "request-1", diagnostics: "metrics" })).toMatchObject(legacy);
});

test("membership requires team scope, rejects unknown filters and reuses the existing result limit", () => {
  expect(() => parseDatabaseScenarioParameters({ id: "team-members", parameters: {} })).toThrow();
  expect(() => parseDatabaseScenarioParameters({ id: "team-members", parameters: { teamId: "" } })).toThrow();
  expect(() => parseDatabaseScenarioParameters({ id: "team-members", parameters: { teamId: "team-fixture", sql: "select 1" } })).toThrow();
  expect(() => parseDatabaseScenarioParameters({ id: "team-members", parameters: { teamId: "team-fixture", limit: String(DATABASE_SCENARIO_MAX_ROWS + 1) } })).toThrow();
  expect(parseDatabaseScenarioParameters({ id: "team-members", parameters: { teamId: "team-fixture", limit: String(DATABASE_SCENARIO_MAX_ROWS) } }))
    .toEqual({ id: "team-members", parameters: { teamId: "team-fixture", limit: DATABASE_SCENARIO_MAX_ROWS } });
});

test("legacy empty parameters, time range, workspace scope and key filters retain dedicated validation", () => {
  expect(parseDatabaseScenarioParameters({ id: "scheduled-jobs", parameters: { type: "", from: "", until: "", limit: "" } }).parameters)
    .toEqual({ type: undefined, from: undefined, until: undefined, limit: undefined });
  expect(() => parseDatabaseScenarioParameters({ id: "scheduled-jobs", parameters: { from: "2026-01-02T00:00:00Z", until: "2026-01-01T00:00:00Z" } })).toThrow();
  expect(() => parseDatabaseScenarioParameters({ id: "billing-balances", parameters: {} })).toThrow();
  expect(() => parseDatabaseScenarioParameters({ id: "billing-fulfillments", parameters: {} })).toThrow();
  expect(parseDatabaseScenarioParameters({ id: "billing-fulfillments", parameters: { workspaceId: "workspace-fixture", status: "", from: "", until: "", limit: "1" } }).parameters)
    .toMatchObject({ workspaceId: "workspace-fixture", limit: 1 });
  expect(parseDatabaseScenarioParameters({ id: "feature-changes", parameters: { key: "" } }).parameters).toEqual({ key: undefined });
  expect(() => parseDatabaseScenarioParameters({ id: "feature-changes", parameters: { key: "unknown-feature" } })).toThrow();
});
