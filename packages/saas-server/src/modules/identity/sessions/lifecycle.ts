/** @aiPurpose Project authoritative D1 sessions into the native identity and workspace model. */
import "server-only";
import type { SessionLifecycleRepo } from "../repository/index";
import type { SessionIdentityReader } from "./identity";
import { createSessionWorkspaceSelection, type SessionWorkspaceSelection } from "./selection";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";

const TEAM_PRINCIPAL_REFRESH_BATCH_SIZE = 5;

export interface SessionLifecycle extends SessionWorkspaceSelection {
  deleteSession(input: { sessionId: string; userId: string }): Promise<void>;
  updateAllSessionsOfUser(userId: string): Promise<void>;
  deleteAllSessionsOfUser(userId: string): Promise<void>;
  refreshTeamMemberSessions(teamId: string): Promise<void>;
}

export interface SessionLifecycleDependencies {
  repo: SessionLifecycleRepo;
  identity: SessionIdentityReader;
  purgePrincipalCaches(userId: string): Promise<void>;
  now(): Date;
}

export function createSessionLifecycle({ repo, identity, purgePrincipalCaches, now }: SessionLifecycleDependencies): SessionLifecycle {
  return { ...createSessionWorkspaceSelection({ repo, identity, now }), deleteSession, updateAllSessionsOfUser, deleteAllSessionsOfUser, refreshTeamMemberSessions };

  async function deleteSession({ sessionId, userId }: { sessionId: string; userId: string }): Promise<void> {
    await repo.deleteSession({ sessionId, userId });
  }

  /** Browser reads load current D1 state; only bearer projections need invalidation after a business write. */
  async function updateAllSessionsOfUser(userId: string): Promise<void> {
    await purgePrincipalCaches(userId);
  }

  async function deleteAllSessionsOfUser(userId: string): Promise<void> {
    await repo.deleteUserSessions({ userId });
  }

  async function refreshTeamMemberSessions(teamId: string): Promise<void> {
    const memberships = await repo.listTeamMembers({ teamId });
    await mapInBatches({ items: memberships, batchSize: TEAM_PRINCIPAL_REFRESH_BATCH_SIZE,
      fn: (membership) => updateAllSessionsOfUser(membership.userId) });
  }

}
