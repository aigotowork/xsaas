import "server-only";

import { implement } from "@orpc/server";
import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { createVerifyEmail } from "@xsaas/saas-server/modules/account/verify-email.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { verificationContract } from "../contracts/verification.ts";

export function createVerificationContext() {
  return { verify: createVerifyEmail({ auth: createApplicationAuth().api }) };
}

const verification = implement(verificationContract).$context<ReturnType<typeof createVerificationContext> & { operation: OperationContext }>().use(operationMiddleware);

export const verificationRouter = verification.router({
  verifyEmail: verification.verifyEmail.handler(({ input, context }) => context.verify({
    ...input,
    getRequestHeaders: context.operation.getRequestHeaders,
    applyResponseHeaders: context.operation.applyResponseHeaders,
  })),
});
