/** @aiPurpose Aggregate observed SQL subtotals separately from diagnostic overhead and missing coverage. */
import type { DatabaseExecutionDiagnostics, DatabaseQueryPlan, DatabaseStatementExecution } from "../explorer-contracts";
import type { DatabaseObservation } from "../model";

/** @aiUsage Missing observations remain null; partial sums describe only the observed statements. */
export function summarizeDatabaseExecution({ observation, plans, planRequested, instrumented }: {
  observation: DatabaseObservation;
  plans: DatabaseQueryPlan[];
  planRequested: boolean;
  instrumented: boolean;
}): DatabaseExecutionDiagnostics {
  const targets = observation.statements.filter((statement) => statement.purpose === "scenario");
  const diagnostic = observation.statements.filter((statement) => statement.purpose === "diagnostic");
  const metricsCoverage = getMetricsCoverage({ targets, instrumented, exceededBudget: observation.targetBudgetExceeded });
  const planCoverage = getPlanCoverage({ targets, plans, planRequested, instrumented, exceededBudget: observation.exceededBudget });
  const reasons = new Set<string>();
  if (!instrumented) {
    reasons.add("AUTHORITATIVE_SERVICE_NOT_INSTRUMENTED");
  }
  if (metricsCoverage !== "complete") {
    reasons.add(metricsCoverage === "partial" ? "METRICS_PARTIAL" : "METRICS_UNAVAILABLE");
  }
  if (observation.exceededBudget) {
    reasons.add("OBSERVATION_BUDGET_EXCEEDED");
  }
  for (const plan of plans) {
    if (plan.reason) {
      reasons.add(plan.reason);
    }
  }
  return { statements: observation.statements, plans, metricsCoverage, planCoverage, reasons: [...reasons],
    summary: { observedStatementCount: targets.length, rowsRead: subtotal({ statements: targets, key: "rowsRead" }),
      rowsWritten: subtotal({ statements: targets, key: "rowsWritten" }), sqlDurationMs: subtotal({ statements: targets, key: "sqlDurationMs" }),
      returnedSqlRows: subtotal({ statements: targets, key: "returnedSqlRows" }), diagnosticRowsRead: subtotal({ statements: diagnostic, key: "rowsRead" }),
      diagnosticWallMs: diagnostic.reduce((sum, statement) => sum + statement.bindingWallMs, 0) } };
}

function getMetricsCoverage({ targets, instrumented, exceededBudget }: {
  targets: DatabaseStatementExecution[]; instrumented: boolean; exceededBudget?: boolean;
}): DatabaseExecutionDiagnostics["metricsCoverage"] {
  const complete = instrumented && targets.length > 0 && !exceededBudget && targets.every((statement) =>
    statement.rowsRead !== null && statement.rowsWritten !== null && statement.sqlDurationMs !== null && statement.returnedSqlRows !== null);
  if (complete) {
    return "complete";
  }
  return targets.some((statement) => statement.rowsRead !== null || statement.sqlDurationMs !== null) ? "partial" : "unavailable";
}

function getPlanCoverage({ targets, plans, planRequested, instrumented, exceededBudget }: {
  targets: DatabaseStatementExecution[]; plans: DatabaseQueryPlan[]; planRequested: boolean; instrumented: boolean; exceededBudget: boolean;
}): DatabaseExecutionDiagnostics["planCoverage"] {
  if (!planRequested) {
    return "not_requested";
  }
  const complete = instrumented && plans.length > 0 && !exceededBudget && plans.length === targets.length && plans.every((plan) => plan.state === "complete");
  if (complete) {
    return "complete";
  }
  return plans.some((plan) => plan.state === "complete" || plan.state === "partial") ? "partial" : "unavailable";
}

function subtotal({ statements, key }: {
  statements: DatabaseStatementExecution[];
  key: "rowsRead" | "rowsWritten" | "sqlDurationMs" | "returnedSqlRows";
}): number | null {
  const values = statements.map((statement) => statement[key]).filter((value) => value !== null);
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0);
}
