import "server-only";
import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { adminOAuthAppContract } from "@xsaas/saas-server/contracts/admin/oauth-apps.ts";
import type { OAuthAppAdministration, OAuthAppSummary } from "@xsaas/saas-server/modules/oauth/index.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { adminOAuthAppListSchema, adminOAuthAppSchema } from "@xsaas/saas-server/modules/api/schemas/admin.schema.ts";
type OAuthAppResponse = z.output<typeof adminOAuthAppSchema>;
interface AdminOAuthAppContext {
  operation: OperationContext;
  oauthApps: OAuthAppAdministration;
}
type OAuthApp = OAuthAppSummary;
// `verifiedAt` is the stored fact; `isVerified` is the decision every caller actually reads, so
// both are published rather than making a client re-derive one from the other.
function toOAuthAppResponse(app: OAuthApp): OAuthAppResponse {
  return {
    clientId: app.clientId,
    name: app.name,
    isVerified: app.verifiedAt !== null,
    registrationSource: app.registrationSource,
    redirectUris: app.redirectUris,
    verifiedAt: app.verifiedAt ? app.verifiedAt.toISOString() : null,
    createdAt: app.createdAt.toISOString(),
  };
}
const adminOAuthAppImplementation = implement(adminOAuthAppContract).$context<AdminOAuthAppContext>().use(operationMiddleware);
export const adminOAuthAppRouter = adminOAuthAppImplementation.router({
    adminListOAuthApps: adminOAuthAppImplementation.adminListOAuthApps.handler(async ({ input: request, context }) => {
      const { page, pageSize } = request.query;
      const { apps, totalCount } = await context.oauthApps.listOAuthApps({ page, pageSize });
      return {
        apps: apps.map(toOAuthAppResponse),
        totalCount,
        page,
        pageSize,
        totalPages: Math.ceil(totalCount / pageSize),
      } satisfies z.output<typeof adminOAuthAppListSchema>;
    }),
    adminSetOAuthAppVerified: adminOAuthAppImplementation.adminSetOAuthAppVerified.handler(async ({ input: request, context }) => {
      const { clientId } = request.params;
      const { isVerified } = request.body;
      // The UPDATE reports whether the row existed, so an unknown client answers 404 rather than a
      // silently-successful no-op, and one round trip serves both the check and the response.
      const app = await context.oauthApps.setOAuthAppVerified({ clientId, isVerified });
      if (!app) {
        throw new ActionError("NOT_FOUND", "OAuth app not found");
      }
      return toOAuthAppResponse(app);
    })
});
