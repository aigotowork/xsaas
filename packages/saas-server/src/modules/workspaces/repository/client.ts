/** @aiPurpose Preserve personal-workspace graph atomicity and eligibility inside native D1 writes. */
import "server-only";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { buildMembershipInsert, buildTeamInsert, isUniqueConstraintError, whenEligiblePersonalOwner, whenTeamExists } from "@xsaas/saas-server/modules/teams/repository/writes/index.ts";
import { toUnixSeconds } from "@xsaas/saas-cloudflare/database/d1-write.ts";
import type { PersonalWorkspaceRepo } from "./contracts";

/** @aiPurpose Bind personal provisioning to the current primary-consistent D1 session. @aiUsage Duplicate ownership reads the competing complete graph; all other storage errors propagate. */
export function createPersonalWorkspaceRepo({ db }: { db: ReturnType<typeof getDB> }): PersonalWorkspaceRepo {
  return {
    readOwner: (userId) => db.query.userTable.findFirst({ where: { id: userId },
      columns: { id: true, emailVerified: true, bannedAt: true, firstName: true, lastName: true, email: true } }),
    async readWorkspace(userId) {
      const workspace = await db.query.teamTable.findFirst({ where: { personalOwnerId: userId }, with: { memberships: { where: { userId } } } });
      if (!workspace) {
        return null;
      }
      const { memberships, ...team } = workspace;
      return { team, membership: memberships[0] };
    },
    async provisionAtomically({ userId, teamId, membershipId, name, slug, now }) {
      const nowSec = toUnixSeconds(now);
      const d1 = db.$client;
      try {
        await d1.batch([
          buildTeamInsert(d1, { id: teamId, name, slug, personalOwnerId: userId, description: null, avatarUrl: null, nowSec }, whenEligiblePersonalOwner({ userId })),
          buildMembershipInsert(d1, { id: membershipId, teamId, userId, roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: true,
            invitedBy: userId, invitedAtSec: nowSec, joinedAtSec: nowSec, nowSec }, whenTeamExists(teamId)),
        ]);
      } catch (error) {
        if (!isUniqueConstraintError(error)) {
          throw error;
        }
      }
    },
  };
}
