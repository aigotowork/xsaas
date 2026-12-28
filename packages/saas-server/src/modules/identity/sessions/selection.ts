/** @aiPurpose Resolve live workspace visibility and persist cookie-session selection without bearer effects. */
import "server-only";
import type { SessionLifecycleRepo } from "../repository/index";
import type { SessionIdentityReader } from "./identity";
import type { SessionTeam } from "./model";
import { selectWorkspace } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";

export interface SessionWorkspaceSelection {
  updateSessionSelectedTeam(input: { sessionId: string; userId: string; selectedTeam: string | undefined }): Promise<{ selectedTeam: string | undefined } | null>;
  resolveSelectedWorkspace(input: { userId: string; selectedTeam?: string | null }): Promise<{ teams: SessionTeam[]; selectedTeam: string | undefined }>;
}

export function createSessionWorkspaceSelection({ repo, identity, now }: {
  repo: Pick<SessionLifecycleRepo, "selectTeam">;
  identity: SessionIdentityReader;
  now(): Date;
}): SessionWorkspaceSelection {
  return {
    updateSessionSelectedTeam: (input) => repo.selectTeam({ ...input, now: now() }),
    async resolveSelectedWorkspace({ userId, selectedTeam }) {
      const teams = await identity.getUserTeamsWithPermissions(userId);
      return { teams, selectedTeam: selectWorkspace({ teams, selectedTeamId: selectedTeam ?? undefined })?.id };
    },
  };
}
