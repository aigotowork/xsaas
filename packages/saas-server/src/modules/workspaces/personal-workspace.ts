/** @aiPurpose Provision or validate a permanent personal tenant using explicit storage and time. */
import "server-only";
import { TEAM_NAME_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { isMembershipCurrentlyActive } from "@xsaas/saas-server/modules/teams/policy/index.ts";
import type { PersonalWorkspaceService, PersonalWorkspaceDependencies } from "./contracts";
import type { Workspace, PersonalWorkspaceOwner } from "./model/index";

const PROVISION_ATTEMPTS = 3;

/** @aiPurpose Construct personal-workspace provisioning without implicit resources. @aiUsage Trusted hydration/onboarding; storage errors propagate for retry, and malformed existing ownership is never repaired by creating another tenant. */
export function createPersonalWorkspaceService({ repo, now, randomId, randomHex }: PersonalWorkspaceDependencies): PersonalWorkspaceService {
  async function readPersonalWorkspace(userId: string): Promise<Workspace | null> {
    const workspace = await repo.readWorkspace(userId);
    if (!workspace) {
      return null;
    }
    const { team, membership } = workspace;
    if (!membership || !isMembershipCurrentlyActive({ ...membership, personalOwnerId: team.personalOwnerId, now: now() }) ||
      !membership.isSystemRole || membership.roleId !== SYSTEM_ROLES_ENUM.OWNER) {
      throw new Error("Personal workspace has no permanent owner membership");
    }
    return team;
  }
  return {
    async ensurePersonalWorkspace({ userId, owner }) {
      if (owner && owner.id !== userId) {
        throw new Error("Personal workspace owner does not match the requested user");
      }
      const user = owner ?? await repo.readOwner(userId);
      if (!isEligible(user)) {
        return null;
      }
      const existing = await readPersonalWorkspace(userId);
      if (existing) {
        return existing;
      }
      const requestedAt = now();
      const name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.email || user.id;
      for (let attempt = 0; attempt < PROVISION_ATTEMPTS; attempt++) {
        await repo.provisionAtomically({ userId, teamId: `team_${randomId()}`, membershipId: `tmem_${randomId()}`,
          name: name.slice(0, TEAM_NAME_MAX_LENGTH), slug: `personal-${randomHex(18)}`, now: requestedAt });
        const workspace = await readPersonalWorkspace(userId);
        if (workspace) {
          return workspace;
        }
        if (!isEligible(await repo.readOwner(userId))) {
          return null;
        }
      }
      throw new Error("Personal workspace provisioning failed");
    },
  };
}
function isEligible(user: PersonalWorkspaceOwner | undefined): user is PersonalWorkspaceOwner {
  return user?.emailVerified === true && user.bannedAt === null;
}
