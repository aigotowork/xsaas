import "server-only";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { SessionWithMeta } from "@xsaas/saas-server/contracts/types.ts";
import { parseUserAgent } from "@xsaas/saas-server/runtime/utils/parse-user-agent.ts";
import { selectWorkspace } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";

import type { AccountSessions } from "./contracts";
import type { AccountAccess } from "./ports";
import type { AccountSessionRepo } from "@xsaas/saas-server/modules/account/repository/profile/index.ts";

export function createAccountSessions({ access, repo, now }: {
  access: AccountAccess; repo: AccountSessionRepo; now: () => Date;
}): AccountSessions {
  return { getUserSessions, revokeUserSession };

  async function getUserSessions(): Promise<SessionWithMeta[]> {
    const session = await access.getCurrentSession();

    if (!session?.user?.id) {
      throw new ActionError("NOT_AUTHORIZED", { key: "Client.Settings.Sessions.errorUnauthorized" });
    }

    const sessions = await repo.listLive({ userId: session.user.id, now: now() });
    return sessions.map((record) => ({
      id: record.id, userId: record.userId,
      createdAt: record.createdAt.getTime(), expiresAt: record.expiresAt.getTime(),
      expiration: record.expiresAt, user: session.user, teams: session.teams,
      selectedTeam: selectWorkspace({ teams: session.teams ?? [], selectedTeamId: record.selectedTeam ?? undefined })?.id,
      ip: record.ipAddress, userAgent: record.userAgent,
      isCurrentSession: record.id === session.id,
      parsedUserAgent: parseUserAgent(record.userAgent),
    }));
  }

  // Scoped by the caller's own user id, so a foreign session id can only ever delete nothing.
  async function revokeUserSession({ sessionId }: { sessionId: string }) {
    const session = await access.getCurrentSession();

    if (!session) {
      throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
    }

    await repo.delete({ sessionId, userId: session.user.id });

    return { success: true as const };
  }
}
