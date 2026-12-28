/** @aiPurpose Assemble live administrator identity within the current request. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createIdentityAuthorityRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";
import { createAdminIdentity, type AdminIdentity } from "@xsaas/saas-server/modules/administration/admin-principal/index.ts";
import { requirePrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { requireAdmin, requireCookieSession } from "./current-session";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

/** @aiPurpose Supply current D1 authority and bearer context. @aiUsage Create per request; MCP passes its explicit principal before ambient dispatch. */
export function createApplicationAdminIdentity(): AdminIdentity {
  return createAdminIdentity({ store: createIdentityAuthorityRepo({ database: getDB() }), currentPrincipal: requirePrincipal });
}

/** Resolve browser-only staff authority against the live account role on each operation. */
export async function requireApplicationLiveBrowserAdmin(): Promise<string> {
  await requireCookieSession();
  const session = await requireAdmin();
  if (!await createApplicationAdminIdentity().isLiveAdmin({ userId: session.userId })) {
    throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
  }
  return session.userId;
}
