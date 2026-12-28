/** @aiPurpose Bind customer-credentials browser operations while preserving native domain and browser effects. */
import "server-only";
import type { AdminApiKeyAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { implement } from "@orpc/server";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement({ revokeCustomerApiKey: administrationContract.revokeCustomerApiKey }).$context<{ operation: OperationContext; adminKeys: Pick<AdminApiKeyAdministration, "revokeCustomerApiKey">; }>().use(operationMiddleware);

/** @aiPurpose Share the customer-credentials implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const administrationCustomerCredentialsRouter = implementation.router({
  revokeCustomerApiKey: implementation.revokeCustomerApiKey.handler(async ({ input, context }) => {
    return context.adminKeys.revokeCustomerApiKey(input);
  }),
});
