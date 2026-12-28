import "server-only";
import { isAdminScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import type { AdminOAuthGrants, AdminOAuthGrantsDependencies } from "./contracts";

export function createAdminOAuthGrants({ grants, requireAdmin, requireVerifiedUser }: AdminOAuthGrantsDependencies): AdminOAuthGrants {
  return {
    async listAdminOAuthGrants() {
      await requireAdmin();
      return (await grants.listConnectedApps()).filter((app) => app.scopes.some(isAdminScope));
    },
    async revokeAdminOAuthGrant({ grantId }) {
      await requireAdmin();
      const userId = await requireVerifiedUser();
      await grants.revokeConnectedAppForUser({ grantId, userId });
    },
  };
}
