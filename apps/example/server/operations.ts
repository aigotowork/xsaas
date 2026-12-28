import "server-only";
import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { exampleContract } from "@xsaas/app/contracts/library.ts";
import type { createExampleLibrary } from "./library.ts";

const implementation = implement(exampleContract).$context<{ operation: OperationContext; library: ReturnType<typeof createExampleLibrary> }>().use(operationMiddleware);
export const exampleRouter = implementation.router({
  listExampleArticles: implementation.listExampleArticles.handler(({ context }) => context.library.listArticles()),
});

