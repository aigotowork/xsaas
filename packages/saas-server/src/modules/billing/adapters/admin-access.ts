/** @aiPurpose Adapt the existing staff-session gate and shared live authority into Billing's staff port. */
import "server-only";
import { cache } from "react";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { AdminIdentity } from "@xsaas/saas-server/modules/administration/admin-principal/index.ts";
import type { AdminBillingDependencies } from "@xsaas/saas-server/modules/administration/billing/ports.ts";

export function createBillingAdminAccess({ requireSession, identity }: {
  requireSession(): Promise<{ userId: string }>;
  identity: Pick<AdminIdentity, "isLiveAdmin">;
}): Pick<AdminBillingDependencies, "requireAdmin"> {
  return {
    requireAdmin: cache(async () => {
      const session = await requireSession();
      if (!await identity.isLiveAdmin({ userId: session.userId })) {
        throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
      }
      return { actorId: session.userId };
    }),
  };
}
