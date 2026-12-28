/// <reference types="vite/client" />
/** @aiPurpose Discover browser-safe query inputs and share exact validation with execution. */
import { maxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import type { DatabaseQueryInput } from "./query-input";
export { DATABASE_SCENARIO_DEFAULT_ROWS, DATABASE_SCENARIO_MAX_ROWS } from "./query-input";

const modules = import.meta.glob<DatabaseQueryInput[]>("./query-inputs/*.ts", { eager: true, import: "databaseQueryInputs" });
export const databaseQueryInputs = Object.values(modules).flat().sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
const inputs = new Map(databaseQueryInputs.map((definition) => [definition.id, definition]));
if (inputs.size !== databaseQueryInputs.length || inputs.size === 0) {
  throw new Error("Database query input IDs must be nonempty and unique.");
}
export const DATABASE_SCENARIO_IDS = databaseQueryInputs.map((definition) => definition.id);

export const databaseScenarioRequestSchema = z.strictObject({
  id: z.string().min(1).max(128).refine((id) => inputs.has(id)),
  parameters: z.record(z.string().min(1).max(64), maxString(255)).refine((value) => Object.keys(value).length <= 8),
});

/** @aiPurpose Validate against the discovered owning input schema. @aiUsage No query implementation or resource is loaded by browser validation. */
export function parseDatabaseScenarioParameters(input: { id: string; parameters: Record<string, string> }): { id: string; parameters: Record<string, unknown> } {
  const envelope = databaseScenarioRequestSchema.parse(input);
  const definition = inputs.get(envelope.id);
  if (!definition) {
    throw new Error("Unknown database query.");
  }
  return { id: envelope.id, parameters: definition.parameters.parse(envelope.parameters) };
}

/** @aiPurpose Retain one canonical transport snapshot across browser and execution. @aiUsage Time fields come from owning schema metadata rather than a second field list. */
export function serializeDatabaseScenarioParameters(input: { id: string; parameters: Record<string, unknown> }): Record<string, string> {
  const definition = inputs.get(input.id);
  return Object.fromEntries(Object.entries(input.parameters).filter(([, value]) => value !== undefined).map(([key, value]) => {
    const field = definition?.parameters.shape[key];
    return [key, field?.meta()?.control === "datetime" && typeof value === "number" ? new Date(value).toISOString() : String(value)];
  }));
}
