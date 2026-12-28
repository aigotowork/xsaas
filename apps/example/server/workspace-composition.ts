import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createApplicationTeamCallerReader } from "@xsaas/saas-server/composition/teams/caller.ts";
import { createApplicationAdminIdentity } from "@xsaas/saas-server/composition/identity/admin-identity.ts";
import { requireOperationCookieSession, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { createExampleContent } from "./content.ts";
import { createLibraryAdministration, createWorkspaceLibrary } from "./library/index.ts";
import { createLibraryRepo } from "./repo/index.ts";

/** Construct only within the admitted invocation using the selected native caller subgroup. */
export function createExampleWorkspaceContext({ operation }: { operation: OperationContext }) {
  const db = getDB();
  return {
    library: createWorkspaceLibrary({
      repo: createLibraryRepo({ db }),
      content: createExampleContent(),
      teams: createApplicationTeamCallerReader({ db }),
      requireActor: async () => {
        const session = await requireOperationCookieSession({ operation });
        if (!session.user.emailVerified) {
          throw new ActionError("FORBIDDEN", { key: "Client.Errors.emailVerificationRequired" });
        }
        return { userId: session.userId };
      },
      now: () => new Date(),
    }),
  };
}

/** Each staff use case rechecks native live authority; operation admission alone is not a durable grant. */
export function createExampleLibraryAdministrationContext({ operation }: { operation: OperationContext }) {
  const authority = createApplicationAdminIdentity();
  return {
    library: createLibraryAdministration({
      repo: createLibraryRepo({ db: getDB() }), content: createExampleContent(), now: () => new Date(),
      requireAdmin: async () => {
        const session = await requireOperationCookieSession({ operation });
        if (!await authority.isLiveAdmin({ userId: session.userId })) {
          throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
        }
        return { userId: session.userId };
      },
    }),
  };
}
