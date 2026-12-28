import "server-only";

import { implement } from "@orpc/server";

import { forgotPasswordContract } from "@xsaas/saas-server/contracts/authentication/forgot-password.ts";
import type { AccountRecovery } from "@xsaas/saas-server/modules/account/contracts.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement(forgotPasswordContract).$context<{ operation: OperationContext; recovery: AccountRecovery }>().use(operationMiddleware);

export const forgotPasswordRouter = implementation.router({
  forgotPassword: implementation.forgotPassword.handler(({ input, context }) => context.recovery.forgotPassword({
    input,
    getRequestHeaders: context.operation.getRequestHeaders,
  })),
});
