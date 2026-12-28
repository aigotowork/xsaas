/** @aiPurpose Bind user-credentials browser operations while preserving native domain and browser effects. */
import "server-only";
import type { UserCredentialAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { implement } from "@orpc/server";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement({ revokeUserConnectedApp: administrationContract.revokeUserConnectedApp, removeUserFromTeam: administrationContract.removeUserFromTeam }).$context<{ operation: OperationContext; userCredentials: UserCredentialAdministration; }>().use(operationMiddleware);

/** @aiPurpose Share the user-credentials implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const administrationUserCredentialsRouter = implementation.router({
  revokeUserConnectedApp: implementation.revokeUserConnectedApp.handler(async ({ input, context }) => {
    const result = await context.userCredentials.revokeUserConnectedApp(input);

    return result;
  }),
  removeUserFromTeam: implementation.removeUserFromTeam.handler(async ({ input, context }) => {
    const result = await context.userCredentials.removeUserFromTeam(input);

    return result;
  }),
});
