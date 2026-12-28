/** @aiPurpose Preserve real-cookie workspace selection with required live membership and session lifecycle capabilities. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { TeamSelection, TeamSelectionDependencies } from "./contracts";

/** @aiPurpose Bind browser session selection without a default identity or repo. @aiUsage Construct in the invocation; the cookie guard runs before membership or selected-team writes. */
export function createTeamSelection({ access, sessions }: TeamSelectionDependencies): TeamSelection {
  return { updateSelectedTeam };

  async function updateSelectedTeam(input: { selectedTeam?: string }): ReturnType<TeamSelection["updateSelectedTeam"]> {
    try {
      const session = await access.requireCookieSession();
      if (input.selectedTeam) {
        const membership = await access.getActiveTeamMembership({ teamId: input.selectedTeam, userId: session.userId });
        if (!membership) {
          throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorTeamNotFoundOrNotMember" });
        }
      }

      const updatedSession = await sessions.updateSessionSelectedTeam({
        sessionId: session.id, userId: session.userId, selectedTeam: input.selectedTeam,
      });
      if (!updatedSession) {
        throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Dashboard.Teams.errorUpdateSelectedTeam" });
      }
      return { success: true, selectedTeam: updatedSession.selectedTeam };
    } catch (error) {
      console.error("Failed to update selected team:", error);
      if (error instanceof ActionError) {
        throw error;
      }
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Dashboard.Teams.errorUpdateSelectedTeam" });
    }
  }
}
