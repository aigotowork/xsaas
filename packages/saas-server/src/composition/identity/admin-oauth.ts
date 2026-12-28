import "server-only";
import { createAdminOAuthGrants, type AdminOAuthGrants } from "@xsaas/saas-server/modules/administration/admin-oauth-grants/index.ts";
import { requireAdmin, requireVerifiedEmail } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { createApplicationOAuthService } from "./oauth";

export function createApplicationAdminOAuthGrants(): AdminOAuthGrants {
  return createAdminOAuthGrants({
    grants: createApplicationOAuthService(),
    requireAdmin,
    requireVerifiedUser: async () => (await requireVerifiedEmail()).userId,
  });
}
