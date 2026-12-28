/** @aiPurpose Bind oauth-apps browser operations while preserving native domain and browser effects. */
import "server-only";
import type { OAuthAppAdministration } from "@xsaas/saas-server/modules/oauth/index.ts";
import { implement } from "@orpc/server";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement({ getOAuthApps: administrationContract.getOAuthApps, setOAuthAppVerified: administrationContract.setOAuthAppVerified, deleteOAuthApp: administrationContract.deleteOAuthApp }).$context<{ operation: OperationContext; oauthApps: OAuthAppAdministration; }>().use(operationMiddleware);

function toHost(uri: string): string {
  try {
    return new URL(uri).host;
  } catch {
    return "";
  }
}

/** @aiPurpose Share the oauth-apps implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const administrationOauthAppsRouter = implementation.router({
  getOAuthApps: implementation.getOAuthApps.handler(async ({ input, context }) => {
    const { apps, totalCount } = await context.oauthApps.listOAuthApps(input);

    return {
      apps: apps.map((app) => ({
        ...app,
        redirectHosts: app.redirectUris.map(toHost).filter(Boolean),
      })),
      totalCount,
      totalPages: Math.ceil(totalCount / input.pageSize),
    };
  }),
  setOAuthAppVerified: implementation.setOAuthAppVerified.handler(async ({ input, context }) => {
    await context.oauthApps.setOAuthAppVerified(input);

    return { clientId: input.clientId };
  }),
  deleteOAuthApp: implementation.deleteOAuthApp.handler(async ({ input, context }) => {
    await context.oauthApps.deleteOAuthApp({ clientId: input.clientId });

    return { clientId: input.clientId };
  }),
});
