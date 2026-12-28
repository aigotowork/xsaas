import type { parseDatabaseScenarioParameters } from "@xsaas/saas-server/modules/diagnostics/schemas/database-scenario.schema.ts";
import type { DatabaseStatementExecution } from "./explorer-contracts";

export type DatabaseScenarioParameters = ReturnType<typeof parseDatabaseScenarioParameters>;

/** @aiPurpose Retain same-call target observations without claiming absent counters. @aiUsage Each target is recorded once; diagnostics carry a separate purpose. */
export interface DatabaseObservation {
  startedAt: number;
  statements: DatabaseStatementExecution[];
  exceededBudget: boolean;
  targetBudgetExceeded?: boolean;
}

export interface DatabaseExecutionClock {
  now(): Date;
  monotonic(): number;
  createId(): string;
}

/** @aiPurpose Give schema and query relationships one endpoint-derived identity. @aiUsage Preserve aligned column pairs and normalize their order before constructing the ID. */
export function getDatabaseRelationId({ fromEntityId, fromColumns, toEntityId, toColumns }: {
  fromEntityId: string; fromColumns: string[]; toEntityId: string; toColumns: string[];
}): string {
  const pairs = fromColumns.map((from, index) => ({ from, to: toColumns[index] }))
    .sort((left, right) => left.from.localeCompare(right.from) || left.to.localeCompare(right.to));
  return `${encodeURIComponent(fromEntityId)}.${pairs.map((pair) => encodeURIComponent(pair.from)).join("+")}->${encodeURIComponent(toEntityId)}.${pairs.map((pair) => encodeURIComponent(pair.to)).join("+")}`;
}
