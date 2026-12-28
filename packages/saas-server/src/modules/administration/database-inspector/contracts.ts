/** @aiPurpose Serializable contracts for the administrator data dictionary and curated read-only queries. */

export interface DatabaseColumnDescription {
  name: string;
  label: string;
  description: string;
  dataType: string;
  nullable: boolean;
  primaryKey: boolean;
  format?: string;
  references?: string;
}

export interface DatabaseTableDescription {
  name: string;
  label: string;
  description: string;
  lifecycle: string;
  source: string;
  columns: DatabaseColumnDescription[];
}

export interface DatabaseQueryParameter {
  name: string;
  label: string;
  description: string;
  type: "text" | "number" | "datetime" | "select";
  required: boolean;
  options?: { value: string; label: string }[];
  defaultValue?: string;
  minimum?: number;
  maximum?: number;
  maxLength?: number;
}

export interface DatabaseScenario {
  id: string;
  title: string;
  description: string;
  whenToUse: string;
  resultDescription: string;
  emptyDescription: string;
  source: string;
  tables: string[];
  parameters: DatabaseQueryParameter[];
}

export type DatabaseCell = string | number | boolean | null;

export interface DatabaseScenarioResult {
  columns: { key: string; label: string; description: string }[];
  rows: Record<string, DatabaseCell>[];
  executedAt: string;
  truncated: boolean;
  source: string;
  queries?: { sql: string; parameters: DatabaseCell[] }[];
  queryGraph?: import("./explorer-contracts").DatabaseQueryGraph;
}

/** @aiPurpose Expose a resource-neutral query capability for the inspector. @aiUsage Application composition supplies bound reads; descriptions never load operational records. */
export interface DatabaseInspectionQuery {
  id: string;
  source: string;
  columns: readonly string[];
  instrumented: boolean;
  describe(): import("./explorer-contracts").DatabaseQueryGraph;
  read(input: { parameters: Record<string, string>; observation?: import("./model").DatabaseObservation }): Promise<Pick<DatabaseScenarioResult, "rows" | "queries" | "truncated" | "queryGraph">>;
}

/** @aiPurpose Execute bounded, allowlisted, read-only operational scenarios. @aiUsage Guard browser access before invoking; exploration never repeats a target read for metrics. */
export interface DatabaseInspector {
  list(input: { locale: import("@xsaas/app/config/i18n/config.ts").Locale }): Promise<DatabaseScenario[]>;
  describe(input: { id: string }): import("./explorer-contracts").DatabaseQueryGraph;
  run(input: DatabaseScenarioInput): Promise<DatabaseScenarioResult>;
  explore(input: DatabaseScenarioExploreInput): Promise<import("./explorer-contracts").DatabaseScenarioExecution>;
}

export interface DatabaseScenarioInput {
  id: string;
  parameters: Record<string, string>;
  locale: import("@xsaas/app/config/i18n/config.ts").Locale;
}

export interface DatabaseScenarioExploreInput extends DatabaseScenarioInput {
  requestId: string;
  diagnostics: "metrics" | "metrics-and-plan";
}
