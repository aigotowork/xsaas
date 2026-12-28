/** @aiPurpose Bound the subset of the Studio wire protocol supported by the D1 workbench. */
import { z } from "@xsaas/saas-server/contracts/validation.ts";

const MAX_SQL_LENGTH = 65_536;
const MAX_PARAMETERS = 100;
const MAX_BATCH_STATEMENTS = 50;
const MAX_IDENTIFIER_LENGTH = 255;

const sql = z.string().min(1).max(MAX_SQL_LENGTH);
const identifier = z.string().max(MAX_IDENTIFIER_LENGTH);
const query = z.object({
  sql,
  parameters: z.array(z.union([z.null(), z.boolean(), z.number(), z.string().max(MAX_SQL_LENGTH)])).max(MAX_PARAMETERS),
  transformations: (z.record(identifier, z.literal("json-parse"))).optional(),
});

/** @aiUsage Parse every Studio request before passing its SQL and parameters to D1. */
export const databaseStudioRequestSchema = z.discriminatedUnion("procedure", [
  z.object({ procedure: z.literal("query"), query, schema: z.literal("main").optional() }),
  z.object({
    procedure: z.literal("transaction"),
    queries: z.array(query).min(1).max(MAX_BATCH_STATEMENTS),
  }),
]);

export type DatabaseStudioRequest = z.output<typeof databaseStudioRequestSchema>;
