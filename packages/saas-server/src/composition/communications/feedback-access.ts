/** @aiPurpose Adapt current browser sessions and bearer principals to injected live administrator authority. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { AdminIdentity } from "@xsaas/saas-server/modules/administration/admin-principal/index.ts";
import { getBearerPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { requireAdmin } from "@xsaas/saas-server/composition/identity/current-session.ts";
import type { FeedbackAccess } from "@xsaas/saas-server/modules/feedback/index.ts";

/** @aiPurpose Supply feedback access using the native live administrator capability. @aiUsage Resolve request identity on each call; the application supplies authority without duplicating role or scope rules. */
export function createFeedbackAccess({ identity }: { identity: Pick<AdminIdentity, "assertPrincipal" | "isLiveAdmin"> }): FeedbackAccess {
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
  };
}
