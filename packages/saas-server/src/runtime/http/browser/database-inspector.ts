/** @aiPurpose Bind private database inspector reads to their existing domain services. */
import "server-only";
import { implement } from "@orpc/server";
import { databaseInspectorContract } from "@xsaas/saas-server/contracts/browser/database-inspector.ts";
import type { DatabaseInspector } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement(databaseInspectorContract)
  .$context<DatabaseInspectorContext>()
  .use(operationMiddleware);

/** @aiPurpose Reuse scenario execution after shared browser admission. @aiUsage Failed correlated executions remain data; transport failures use the shared problem mapper. */
export const databaseInspectorRouter = implementation.router({
  runDatabaseScenario: implementation.runDatabaseScenario.handler(({ input, context }) => context.inspector.run(input)),
  runDatabaseScenarioExecution: implementation.runDatabaseScenarioExecution.handler(({ input, context }) => context.inspector.explore(input)),
});

interface DatabaseInspectorContext {
  operation: OperationContext;
  inspector: DatabaseInspector;
}
