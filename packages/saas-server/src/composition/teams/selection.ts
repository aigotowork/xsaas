/** @aiPurpose Compose real-cookie workspace selection after browser operation admission. */
import "server-only";
import { createTeamSelection } from "@xsaas/saas-server/modules/teams/selection.ts";
import type { TeamSelection } from "@xsaas/saas-server/modules/teams/contracts.ts";

/** @aiPurpose Supply current membership and D1 session lifecycle. @aiUsage No bearer or KV projection substitutes for the cookie guard. */
export function createApplicationTeamSelection(): TeamSelection {
  return createTeamSelection({
    access: {
      async requireCookieSession() {
        const { requireCookieSession } = await import("@xsaas/saas-server/composition/identity/current-session.ts");
        return requireCookieSession();
      },
      async getActiveTeamMembership(input) {
        const { getActiveTeamMembership } = await import("@xsaas/saas-server/composition/teams/membership.ts");
        return getActiveTeamMembership(input);
      },
    },
    sessions: {
      async updateSessionSelectedTeam(input) {
        const { createApplicationSessionWorkspaceSelection } = await import("../identity/session");
        return createApplicationSessionWorkspaceSelection().updateSessionSelectedTeam(input);
      },
    },
  });
}
