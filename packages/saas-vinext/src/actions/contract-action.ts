/** @aiPurpose Derive browser Server Actions from bound operations without duplicating their policies or services. */
import "server-only";

import { call, type Context, type Procedure } from "@orpc/server";
import type { AnySchema, InferSchemaInput, InferSchemaOutput, Schema } from "@orpc/contract";
import { unstable_rethrow } from "next/navigation";

import { normalizeContractError } from "@xsaas/saas-server/contracts/contract-error.ts";
import type { OperationContext, OperationPolicy } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { actionClient } from "@xsaas/saas-vinext/actions/safe-action.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import { markInvocationPhase, reportInvocationFault } from "@xsaas/saas-cloudflare/observability/invocation.ts";

/** @aiPurpose Derive a next-safe-action adapter from a bound operation. @aiUsage Supply the selected app's operation factory; business providers run only after admission. */
export function createContractAction<InitialContext extends Context, CurrentContext extends Context, InputSchema extends z.ZodType, OutputSchema extends AnySchema, Policy extends OperationPolicy>({
  procedure, createOperation, createContext, onSuccess,
}: {
  procedure: Procedure<InitialContext, CurrentContext, InputSchema, OutputSchema, Record<never, never>, Policy>;
  createOperation: (policy: OperationPolicy) => Promise<OperationContext>;
  createContext: (input: { operation: OperationContext }) => InitialContext | Promise<InitialContext>;
  onSuccess?: (result: { input: z.output<InputSchema>; data: InferSchemaOutput<OutputSchema>; operationId: string }) => void | Promise<void>;
}) {
  const { route, meta, inputSchema } = procedure["~orpc"];
  const { operationId } = route;
  if (!operationId || !inputSchema || !meta.serverAction) {
    throw new Error("A contract action requires an operationId, an input schema and explicit serverAction admission.");
  }

  return actionClient.use(async ({ next }) => {
    markInvocationPhase("context");
    const operation = await createOperation(meta);
    await operation.authorize();
    markInvocationPhase("provider");
    return next({ ctx: { operation, dependencies: await createContext({ operation }) } });
  })
    .metadata({
      actionName: `${operationId}Action`, operationId: operationId,
      surface: meta.auth === "admin" ? "admin" : "audience" in meta ? "public" : "app",
    })
    // Normalize raw and parsed types for next-safe-action without changing the oRPC schema.
    .inputSchema<InputSchema, Schema<InferSchemaInput<InputSchema>, z.output<InputSchema>>>(inputSchema)
    .action(async ({ clientInput, parsedInput, ctx }) => {
      try {
        markInvocationPhase("decode");
        const context = { ...ctx.dependencies, operation: ctx.operation };
        const data = await call(procedure, clientInput, { context });
        if (onSuccess) {
          try {
            markInvocationPhase("response");
            await onSuccess({ input: parsedInput, data, operationId: operationId });
          } catch (error) {
            unstable_rethrow(error);
            reportInvocationFault({ error });
          }
        }
        return data;
      } catch (error) {
        throw normalizeContractError({ error, operationId: operationId });
      }
    });
}
