/** @aiPurpose Declare private JSON reads for the administrator's database inspector. */
import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import type { DatabaseScenarioResult } from "@xsaas/saas-server/modules/administration/database-inspector/contracts.ts";
import type { DatabaseScenarioExecution } from "@xsaas/saas-server/modules/administration/database-inspector/explorer-contracts.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { databaseExplorerRequestSchema } from "@xsaas/saas-server/modules/diagnostics/schemas/database-explorer.schema.ts";
import { databaseScenarioRequestSchema } from "@xsaas/saas-server/modules/diagnostics/schemas/database-scenario.schema.ts";

const HTTP_POLICY = { maxBodyBytes: 8192, sameOrigin: "required", rejectAuthorization: true, cacheControl: "no-store" } as const;
const locale = z.enum(LOCALES);

/** @aiPurpose Keep table results and correlated executions private. @aiUsage Register only in the browser contract root; outputs retain the inspector's internal DTO types. */
export const databaseInspectorContract = {
  runDatabaseScenario: browserOperation({
    operationId: "runDatabaseScenario", auth: "admin", serverAction: false,
    method: "POST", path: "/api/browser/database/scenarios", inputStructure: "compact", http: HTTP_POLICY,
    input: databaseScenarioRequestSchema.extend({ locale }), output: type<DatabaseScenarioResult>(),
  }),
  runDatabaseScenarioExecution: browserOperation({
    operationId: "runDatabaseScenarioExecution", auth: "admin", serverAction: false,
    method: "POST", path: "/api/browser/database/explore", inputStructure: "compact", http: HTTP_POLICY,
    input: databaseExplorerRequestSchema.extend({ locale }), output: type<DatabaseScenarioExecution>(),
  }),
};
