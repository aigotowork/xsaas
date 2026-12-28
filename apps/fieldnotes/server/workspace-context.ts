/** @aiPurpose Compose personal Notes and read-only staff capabilities on Fieldnotes primary D1. */
import "server-only";

import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { requireOperationCookieSession, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { getActiveTeamMembership } from "@xsaas/saas-server/composition/teams/membership.ts";
import { createApplicationAdminIdentity } from "@xsaas/saas-server/composition/identity/admin-identity.ts";
import { createUserAdministrationRepo } from "@xsaas/saas-server/modules/account/repository/users/index.ts";
import { createNotesService } from "./notes/service.ts";
import { createNotesRepository } from "./notes/repository.ts";

export function createNotesContext({ operation }: { operation: OperationContext }) {
  return { notes: createNotesService({
    notesRepo: createNotesRepository({ db: getDB() }),
    now: () => new Date(),
    workspaceAccess: {
      async requireWorkspacePermission({ workspaceId, permission }) {
        const { userId, user } = await requireOperationCookieSession({ operation });
        if (!user.emailVerified) {
          throw new ActionError("FORBIDDEN", { key: "Client.Errors.emailVerificationRequired" });
        }
        const membership = await getActiveTeamMembership({ teamId: workspaceId, userId });
        if (!membership || membership.kind !== "personal" || !membership.permissions.includes(permission)) {
          throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
        }
      },
    },
  }) };
}

export function createStaffContext({ operation }: { operation: OperationContext }) {
  return {
    async listUsers({ page }: { page: number }) {
      const { userId } = await requireOperationCookieSession({ operation });
      if (!await createApplicationAdminIdentity().isLiveAdmin({ userId })) {
        throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
      }
      const { users, totalPages } = await createUserAdministrationRepo({ db: getDB() }).listAdminUsers({ page, pageSize: 25 });
      return { users: users.map(({ id, email }) => ({ id, email })), totalPages };
    },
  };
}
