/** @aiPurpose Declare bounded browser-only administration of native browser sessions. */
import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import type { AdminBrowserSessionPage } from "@xsaas/saas-server/modules/account/administration/native-identity/contracts.ts";
import { adminUserSessionsSchema, revokeAdminUserSessionSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-identity.schema.ts";

/** @aiPurpose Keep browser session administration separate from outgoing OAuth grants and bearer keys. @aiUsage Register once under browserContractDomains; no public/admin HTTP exposure is implied. */
export const adminIdentityContract = {
  listAdminUserSessions: browserOperation({ operationId: "listAdminUserSessions", serverAction: "admin-identity", auth: "admin",
    input: adminUserSessionsSchema, output: type<AdminBrowserSessionPage>() }),
  revokeAdminUserSession: browserOperation({ operationId: "revokeAdminUserSession", serverAction: "admin-identity", auth: "admin",
    input: revokeAdminUserSessionSchema, output: type<{ revoked: boolean }>() }),
};
