/** @aiPurpose Bind email verification to the shared operation policy and trusted attribution context. */
import "server-only";

import { implement } from "@orpc/server";

import { verifyEmailContract } from "@xsaas/saas-server/contracts/authentication/verify-email.ts";
import type { AccountRecovery } from "@xsaas/saas-server/modules/account/contracts.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement(verifyEmailContract).$context<{ operation: OperationContext; recovery: AccountRecovery }>().use(operationMiddleware);

/** @aiPurpose Share the verification implementation across HTTP and generated Actions.
 * @aiUsage Supply trusted request and response header ports from the operation transport. */
export const verifyEmailRouter = implementation.router({
  verifyEmail: implementation.verifyEmail.handler(({ input, context }) => context.recovery.verifyEmail({
    ...input,
    getRequestHeaders: context.operation.getRequestHeaders,
    applyResponseHeaders: context.operation.applyResponseHeaders,
  })),
});
