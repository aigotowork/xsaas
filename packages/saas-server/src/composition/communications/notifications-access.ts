/** @aiPurpose Adapt browser sessions and bearer principals to notification authorization. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { AdminIdentity } from "@xsaas/saas-server/modules/administration/admin-principal/index.ts";
import { getBearerPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { getCurrentSession, requireAdmin } from "@xsaas/saas-server/composition/identity/current-session.ts";
import type { NotificationAccess } from "@xsaas/saas-server/modules/notifications/index.ts";
import type { IdentityAuthorityRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";

/** @aiPurpose Create request-aware notification identity checks. @aiUsage Supply the same database session used by the notification store; identities are resolved on each call. */
export function createNotificationAccess({ authority, identity }: { authority: IdentityAuthorityRepo; identity: AdminIdentity }): NotificationAccess {
  return {
    async requireAdmin(scope) {
      const principal = getBearerPrincipal();
      if (principal) {
        return (await identity.assertPrincipal({ scope, principal })).userId;
      }
      const session = await requireAdmin();
      if (!(await identity.isLiveAdmin({ userId: session.userId }))) {
        throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
      }
      return session.userId;
    },
    async requirePersonalUser() {
      const principal = getBearerPrincipal();
      if (principal && principal.audience.type !== "personal") {
        throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
      }
      const session = await getCurrentSession();
      if (!session) {
        throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
      }
      const user = await authority.findAuthority({ userId: session.userId });
      if (!user || user.bannedAt !== null) {
        throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
      }
      return session.userId;
    },
  };
}
