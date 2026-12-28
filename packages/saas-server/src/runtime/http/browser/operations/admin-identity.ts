/** @aiPurpose Bind native session administration using explicitly supplied request capabilities. */
import "server-only";
import { implement } from "@orpc/server";
import { adminIdentityContract } from "@xsaas/saas-server/contracts/browser/admin-identity.ts";
import type { NativeIdentityAdministration } from "@xsaas/saas-server/modules/account/administration/native-identity/contracts.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement(adminIdentityContract).$context<{
  operation: OperationContext;
  nativeIdentity: NativeIdentityAdministration;
}>().use(operationMiddleware);

/** @aiPurpose Expose the one native implementation for generated browser Actions. @aiUsage Inject nativeIdentity through the registered Action context factory after admission. */
export const adminIdentityRouter = implementation.router({
  listAdminUserSessions: implementation.listAdminUserSessions.handler(({ input, context }) => context.nativeIdentity.listSessions(input)),
  revokeAdminUserSession: implementation.revokeAdminUserSession.handler(({ input, context }) => context.nativeIdentity.revokeSession(input)),
});
