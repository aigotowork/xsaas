/** @aiPurpose Bound explorer correlation and diagnostics without accepting client SQL. */
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { databaseScenarioRequestSchema } from "@xsaas/saas-server/modules/diagnostics/schemas/database-scenario.schema.ts";

/** @aiUsage Validate the private explorer envelope before calling the scenario runtime. */
export const databaseExplorerRequestSchema = databaseScenarioRequestSchema.extend({
  requestId: z.string().min(1).max(128),
  diagnostics: z.enum(["metrics", "metrics-and-plan"]),
});

/** @aiUsage The browser correlation token grants no authorization. */
export type DatabaseExplorerRequest = z.infer<typeof databaseExplorerRequestSchema>;
