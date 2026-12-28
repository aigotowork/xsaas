/** @aiPurpose Supply query metadata with deliberately unavailable I/O for focused graph tests. */
import { vi } from "vitest";
import { createDatabaseInspectorRepo } from "@xsaas/saas-server/modules/diagnostics/repository/index.ts";
import { createDatabaseInspector } from "../scenarios";

vi.mock("server-only", () => ({}));

/** @aiPurpose Describe actual native queries without operational reads. @aiUsage This isolated fixture throws if metadata construction attempts to acquire D1. */
export function getDatabaseScenarioQueryGraph(input: { id: string }) {
  const clock = { now: () => new Date(0), monotonic: () => 0, createId: () => "synthetic-metadata" };
  const empty = async () => ({ rows: [], truncated: false });
  return createDatabaseInspector({ repo: createDatabaseInspectorRepo({ database() { throw new Error("Metadata cannot acquire D1."); }, clock }),
    domains: { balances: empty, fulfillments: empty, featureChanges: empty }, clock,
    translate: async () => { throw new Error("Graph metadata cannot load translations."); },
  }).describe(input);
}
