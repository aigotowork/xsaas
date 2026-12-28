/** @aiPurpose Bind credentials browser operations while preserving native domain and browser effects. */
import "server-only";
import type { AdminApiKeyAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";
import type { AdminOAuthGrants } from "@xsaas/saas-server/modules/administration/admin-oauth-grants/index.ts";
import { implement } from "@orpc/server";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { isAdminScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";

const implementation = implement({ createAdminApiKey: administrationContract.createAdminApiKey, revokeAdminApiKey: administrationContract.revokeAdminApiKey, revokeAdminOAuthGrant: administrationContract.revokeAdminOAuthGrant }).$context<{ operation: OperationContext; adminKeys: AdminApiKeyAdministration; adminOAuthGrants: AdminOAuthGrants; }>().use(operationMiddleware);

/** @aiPurpose Share the credentials implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const administrationCredentialsRouter = implementation.router({
  createAdminApiKey: implementation.createAdminApiKey.handler(async ({ input, context }) => {
    const created = await context.adminKeys.createAdminApiKey(input).catch((error: unknown) => {
      if (error instanceof ActionError && !error.messageKey && error.code === "INPUT_PARSE_ERROR") {
        throw new ActionError(error.code, {
          key: "Client.Admin.Feedback.invalidInternalScopes",
          params: { scopes: input.scopes.filter((scope) => !isAdminScope(scope)).join(", ") },
        });
      }
      throw error;
    });

    // The secret is returned exactly once, here; it is never recoverable afterwards.
    return { secret: created.secret, key: created.key };
  }),
  revokeAdminApiKey: implementation.revokeAdminApiKey.handler(async ({ input, context }) => {
    await context.adminKeys.revokeAdminApiKey({ keyId: input.keyId });

    return { keyId: input.keyId };
  }),
  revokeAdminOAuthGrant: implementation.revokeAdminOAuthGrant.handler(async ({ input, context }) => {
    await context.adminOAuthGrants.revokeAdminOAuthGrant({ grantId: input.grantId });

    return { grantId: input.grantId };
  }),
});
