/** @aiPurpose Share inspection input rules and their browser presentation without storage imports. */
import { timestampString, z } from "@xsaas/saas-server/contracts/validation.ts";

export const DATABASE_SCENARIO_MAX_ROWS = 100;
export const DATABASE_SCENARIO_DEFAULT_ROWS = 50;

export const databaseQueryTimestamp = z.string().max(40).check(timestampString()).transform(Date.parse).pipe(z.number().int().min(0)).meta({ control: "datetime" });
const databaseQueryLimit = z.string().max(3).regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(DATABASE_SCENARIO_MAX_ROWS));

/** @aiPurpose Keep empty optional form values out of repository parameters. @aiUsage Attach presentation metadata to the outer field when necessary. */
export function optionalDatabaseParameter<T extends z.ZodType>(schema: T) {
  return z.union([z.literal("").transform(() => undefined), schema]).optional();
}

export const databaseQueryRowLimit = optionalDatabaseParameter(databaseQueryLimit).meta({ control: "number", minimum: 1, maximum: DATABASE_SCENARIO_MAX_ROWS, defaultValue: String(DATABASE_SCENARIO_DEFAULT_ROWS) });

/** @aiPurpose Enforce a half-open time range for browser and server validation. @aiUsage Call from the owning query input's refinement. */
export function validDatabaseRange(input: { from?: number; until?: number }): boolean {
  return input.from === undefined || input.until === undefined || input.from < input.until;
}

export interface DatabaseQueryInput<TSchema extends z.ZodObject = z.ZodObject> {
  id: string;
  order: number;
  parameters: TSchema;
}
