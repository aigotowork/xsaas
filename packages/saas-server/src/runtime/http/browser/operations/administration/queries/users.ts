/** @aiPurpose Bind users browser operations while preserving native domain and browser effects. */
import "server-only";
import type { UserAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { implement } from "@orpc/server";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement({ getUsers: administrationContract.getUsers }).$context<{ operation: OperationContext; users: UserAdministration; }>().use(operationMiddleware);

/** @aiPurpose Share the users implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const administrationUsersRouter = implementation.router({
  getUsers: implementation.getUsers.handler(async ({ input, context }) => {
    return context.users.listAdminUsers(input)
  }),
});
