import "server-only";

import { implement } from "@orpc/server";

import { authenticationContract } from "@xsaas/saas-server/contracts/authentication/reset-password.ts";
import type { AccountRecovery } from "@xsaas/saas-server/modules/account/contracts.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

interface AuthenticationContext {
  operation: OperationContext;
  recovery: AccountRecovery;
}

const implementation = implement(authenticationContract).$context<AuthenticationContext>().use(operationMiddleware);

export const authenticationRouter = implementation.router({
  resetPassword: implementation.resetPassword.handler(({ input, context }) => context.recovery.resetPassword(input)),
});
