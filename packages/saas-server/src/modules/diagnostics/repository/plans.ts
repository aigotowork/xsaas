import "server-only";
import { DATABASE_EXPLORER_LIMITS } from "@xsaas/saas-server/modules/diagnostics/policy/database-explorer.ts";
import type { DatabaseQueryGraph, DatabaseQueryPlan } from "@xsaas/saas-server/modules/administration/database-inspector/explorer-contracts.ts";
import type { DatabaseExecutionClock, DatabaseObservation } from "@xsaas/saas-server/modules/administration/database-inspector/model.ts";
import { parseDatabaseQueryPlan } from "@xsaas/saas-server/modules/administration/database-inspector/execution/plan.ts";
import { executeObservedStatement } from "@xsaas/saas-server/runtime/storage/index.ts";

/** @aiUsage Run only after target reads, using the original SQL, parameters and session. */
export async function collectDatabasePlans({ database, observation, queryGraph, clock }: {
  database: Pick<D1DatabaseSession, "prepare">;
  clock: DatabaseExecutionClock;
  observation: DatabaseObservation;
  queryGraph: DatabaseQueryGraph;
}): Promise<DatabaseQueryPlan[]> {
  const plans: DatabaseQueryPlan[] = [];
  let remainingNodes = DATABASE_EXPLORER_LIMITS.planNodes;
  const targets = observation.statements.filter((statement) => statement.purpose === "scenario");
  for (const statement of targets) {
    const collectedAt = clock.now().toISOString();
    if (remainingNodes <= 0 || observation.statements.length >= DATABASE_EXPLORER_LIMITS.statements) {
      observation.exceededBudget = true;
      plans.push({ statementId: statement.id, collectedAt, state: "partial", nodes: [], raw: [], reason: "OBSERVATION_BUDGET_EXCEEDED" });
      continue;
    }
    try {
      const result = await executeObservedStatement({ database, observation, clock, purpose: "diagnostic",
        sql: `EXPLAIN QUERY PLAN ${statement.sql}`, parameters: statement.parameters, source: statement.source,
        occurrenceIds: statement.occurrenceIds, queryStepId: `${statement.queryStepId}:plan` });
      const parsed = parseDatabaseQueryPlan({ statement, queryGraph, rows: result.results, collectedAt, limit: remainingNodes });
      remainingNodes -= parsed.raw.length;
      if (result.results.length > parsed.raw.length) {
        observation.exceededBudget = true;
      }
      plans.push(parsed);
    } catch {
      plans.push({ statementId: statement.id, collectedAt, state: "failed", nodes: [], raw: [], reason: "PLAN_FAILED" });
    }
  }
  return plans;
}
