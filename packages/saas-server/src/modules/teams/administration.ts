/** @aiPurpose Apply staff-authorized tenant mutations while retaining owner protection and post-commit behavior. */
import "server-only";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getWorkspaceKind } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { TeamAdministration, TeamAdministrationDependencies } from "./contracts";
import { createCustomRoleNameResolver } from "./role-names";

/** @aiPurpose Construct trusted administration without selecting identity or storage providers. @aiUsage Call only behind a staff guard, or after the member service has authorized the operation. */
export function createTeamAdministration({ repo, effects }: TeamAdministrationDependencies): TeamAdministration {
  return {
    async applyTeamRename({ teamId, name, actingUserId }) {
      const renamedTeam = await repo.renameTeam({ teamId, name });
      if (!renamedTeam) {
        throw new ActionError("NOT_FOUND", { key: "Client.Dashboard.Teams.errorTeamNotFound" });
      }
      const followUps: Promise<unknown>[] = [
        effects.syncStripeCustomerName({ stripeCustomerId: renamedTeam.stripeCustomerId, name }).catch(logRenameFailure("Stripe customer sync")),
        effects.enqueueTeamSessionsRefresh(teamId).catch(logRenameFailure("team sessions refresh enqueue")),
      ];
      if (actingUserId) {
        followUps.push(effects.updateAllSessionsOfUser(actingUserId).catch(logRenameFailure("acting user sessions")));
      }
      await Promise.all(followUps);
      return renamedTeam;
    },
    async deleteTeamMembership({ teamId, userId }) {
      const membership = await repo.findMembership({ teamId, userId });
      if (!membership) {
        throw new ActionError("NOT_FOUND", { key: "Client.Dashboard.Teams.errorMembershipNotFound" });
      }
      if (membership.roleId === SYSTEM_ROLES_ENUM.OWNER && membership.isSystemRole) {
        throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorCannotRemoveOwner" });
      }
      if (getWorkspaceKind(membership.team) === "personal") {
        throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorTeamPermissionRequired" });
      }
      await repo.deleteMembership({ teamId, userId });
      await effects.updateAllSessionsOfUser(userId);
      return { success: true };
    },
    createCustomRoleNameResolver: (memberships) => createCustomRoleNameResolver({ repo, memberships }),
  };
}

function logRenameFailure(step: string) {
  return (error: unknown) => {
    console.error(`Team rename follow-up failed: ${step}`, error);
  };
}
