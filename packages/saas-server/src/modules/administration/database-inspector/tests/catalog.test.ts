/** @aiPurpose Check discovery completeness and schema-derived presentation without acquiring D1. */
import { expect, test, vi } from "vitest";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { createDatabaseInspectorRepo } from "@xsaas/saas-server/modules/diagnostics/repository/index.ts";
import { NOTIFICATION_PAGE_LIMITS } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";
import { createDatabaseScenarioCatalog } from "../catalog";
import { createComputedDatabaseQueries } from "../computed-queries";

vi.mock("server-only", () => ({}));

test("catalog requires exactly one capability for every discovered input", () => {
  const queries = capabilities();
  expect(() => createDatabaseScenarioCatalog({ queries: queries.slice(1) })).toThrow("exactly one");
  expect(() => createDatabaseScenarioCatalog({ queries: [...queries, queries[0]] })).toThrow("exactly one");
  expect(() => createDatabaseScenarioCatalog({ queries: queries.map((query, index) => index === 0 ? { ...query, id: "unexpected" } : query) })).toThrow("exactly one");
});

test("catalog derives controls, choices and bounds from the owning schemas without storage", async () => {
  const catalog = createDatabaseScenarioCatalog({ queries: capabilities() });
  const inbox = (await catalog.list({ locale: "en" })).find((query) => query.id === "notification-inbox");
  expect(inbox?.parameters).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: "userId", type: "text", required: true, maxLength: ID_MAX_LENGTH }),
    expect.objectContaining({ name: "unreadOnly", type: "select", options: [{ value: "true", label: "true" }, { value: "false", label: "false" }] }),
    expect.objectContaining({ name: "beforeAt", type: "datetime", required: false }),
    expect.objectContaining({ name: "limit", type: "number", minimum: NOTIFICATION_PAGE_LIMITS.min, maximum: NOTIFICATION_PAGE_LIMITS.max, defaultValue: String(NOTIFICATION_PAGE_LIMITS.default) }),
  ]));
});

function capabilities() {
  const unavailable = async (): Promise<never> => { throw new Error("Metadata must not read records."); };
  const repo = createDatabaseInspectorRepo({ database() { throw new Error("Metadata must not acquire D1."); },
    clock: { now: () => new Date(0), monotonic: () => 0, createId: () => "metadata" } });
  return [...repo.queries, ...createComputedDatabaseQueries({ domains: { balances: unavailable, fulfillments: unavailable, featureChanges: unavailable } })];
}
