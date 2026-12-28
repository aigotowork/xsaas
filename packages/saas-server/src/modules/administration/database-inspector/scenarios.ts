/** @aiPurpose Execute allowlisted inspection policy with explicit readers and clocks. */
import "server-only";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { parseDatabaseScenarioParameters, serializeDatabaseScenarioParameters } from "@xsaas/saas-server/modules/diagnostics/schemas/database-scenario.schema.ts";
import type { DatabaseInspector, DatabaseScenarioResult, DatabaseScenarioExploreInput } from "./contracts";
import type { DatabaseScenarioExecution } from "./explorer-contracts";
import type { DatabaseInspectorDependencies, DatabaseObservation, DatabaseScenarioParameters } from "./ports";
import { summarizeDatabaseExecution } from "./execution/summary";
import { createDatabaseScenarioCatalog } from "./catalog";
import { createComputedDatabaseQueries } from "./computed-queries";
import { getDatabaseResultGraph } from "./graphs/result-graph";

/** @aiPurpose Isolate inspector execution from runtime bindings and other domains. @aiUsage Construct per request with the original D1 readers, diagnostics session and trusted clock. */
export function createDatabaseInspector(dependencies: DatabaseInspectorDependencies): DatabaseInspector {
  const { domains, clock, translate } = dependencies;
  let directory: ReturnType<typeof createDatabaseScenarioCatalog> | undefined;
  function catalog() {
    return directory ??= createDatabaseScenarioCatalog({ queries: [...dependencies.repo.queries, ...createComputedDatabaseQueries({ domains })] });
  }
  return { run: runDatabaseScenario, explore: runDatabaseScenarioExecution,
    list: (input) => catalog().list(input), describe: (input) => catalog().get(input).describe() };

  /** @aiUsage Call after cookie and live platform-admin guards; this never performs recovery or writes. */
  async function runDatabaseScenario({ id, parameters, locale }: {
    id: string;
    parameters: Record<string, string>;
    locale: Locale;
  }): Promise<DatabaseScenarioResult> {
    const input = parseDatabaseScenarioParameters({ id, parameters });
    return executeScenarioRead({ input, locale });
  }

  /** @aiUsage Guard first; injected readers and plans share the original request session. */
  async function runDatabaseScenarioExecution({ id, parameters, locale, requestId, diagnostics }: DatabaseScenarioExploreInput): Promise<DatabaseScenarioExecution> {
    const input = parseDatabaseScenarioParameters({ id, parameters });
    const query = catalog().get({ id: input.id });
    let queryGraph = query.describe();
    const startedAt = clock.now().toISOString();
    const observation: DatabaseObservation = { startedAt: clock.monotonic(), statements: [], exceededBudget: false };
    const instrumented = query.instrumented;
    let result: DatabaseScenarioResult | null = null;
    let graph: DatabaseScenarioExecution["graph"] = { nodes: [], edges: [], coverage: "unavailable", truncated: false };
    let failureCode: "QUERY_FAILED" | null = null;
    try {
      result = await executeScenarioRead({ input, locale, observation });
      queryGraph = result.queryGraph ?? queryGraph;
      graph = getDatabaseResultGraph({ id: input.id, result, queryGraph });
    } catch {
      result = null;
      failureCode = "QUERY_FAILED";
    }
    const scenarioWallMs = clock.monotonic() - observation.startedAt;
    const planRequested = diagnostics === "metrics-and-plan";
    const collectedPlans = planRequested && result && instrumented
      ? await dependencies.repo.collect({ observation, queryGraph }) : [];
    return { run: { id: clock.createId(), requestId, scenarioId: input.id,
      parameters: serializeDatabaseScenarioParameters(input),
      startedAt, completedAt: clock.now().toISOString(), scenarioWallMs, status: failureCode ? "failed" : "completed",
      failureCode, source: catalog().get({ id: input.id }).source }, result, queryGraph, graph,
      diagnostics: summarizeDatabaseExecution({ observation, plans: collectedPlans, planRequested, instrumented }) };
  }

  async function executeScenarioRead({ input, locale, observation }: { input: DatabaseScenarioParameters; locale: Locale; observation?: DatabaseObservation }): Promise<DatabaseScenarioResult> {
    const query = catalog().get({ id: input.id });
    const t = await translate({ locale });
    const result: DatabaseScenarioResult = {
      columns: await mapInBatches({ items: query.columns, batchSize: 8, fn: async (key) => {
        const [label, description] = await Promise.all([t(`columns.${key}.label`), t(`columns.${key}.description`)]);
        return { key, label, description };
      } }),
      rows: [], executedAt: clock.now().toISOString(), truncated: false, source: catalog().get({ id: input.id }).source,
    };
    const rows = await query.read({ parameters: serializeDatabaseScenarioParameters(input), observation });
    return { ...result, ...rows };
  }
}
