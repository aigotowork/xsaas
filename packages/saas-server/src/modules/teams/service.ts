/** @aiPurpose Implement live team collaboration policy independently of runtime providers. */
import "server-only";
import { MAX_TEAMS_CREATED_PER_USER, MAX_TEAMS_JOINED_PER_USER } from "@xsaas/app/config/constants.ts";
import { SYSTEM_ROLES_ENUM, SYSTEM_ROLE_PERMISSIONS, TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getWorkspaceKind } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { generateSlug } from "@xsaas/saas-server/runtime/utils/slugify.ts";
import { filterActiveTeamPermissions } from "./policy/permissions";
import { createTeamAdministration } from "./administration";
import { createInvitationOperations } from "./invitations/service";
import { requireNormalizedTeamActorEmail } from "./policy/email";
import type { TeamService, TeamServiceDependencies } from "./contracts";
import { createTeamCallerReader } from "./caller";

const CREATE_ATTEMPTS = 5;

/** @aiPurpose Construct a replaceable team capability from explicit collaborators. @aiUsage Create within a request; adapters own resources and application composition owns RSC read caching. */
export function createTeamService(deps: TeamServiceDependencies): TeamService {
  const { repo, access, effects, now } = deps;
  const administration = createTeamAdministration({ repo, effects });
  const invitations = createInvitationOperations(deps);
  const service: TeamService = {
    ...invitations,
    getTeamBySlug: (slug) => repo.getTeamBySlug(slug),
    async createTeam({ name, description, avatarUrl, analytics }) {
      const session = await access.requireVerifiedEmail();
      if (!deps.sharedCreationEnabled()) {
        throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorTeamPermissionRequired" });
      }
      const userId = session.userId;
      const counts = await repo.getUserTeamCounts({ userId, now: now() });
      checkCreateCapacity(counts);
      const teamId = `team_${deps.randomId()}`;
      const membershipId = `tmem_${deps.randomId()}`;
      const createdAt = now();
      const baseSlug = generateSlug(name);
      let slug = baseSlug;
      let created = false;
      for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt++) {
        slug = attempt === 0 ? baseSlug : `${baseSlug}-${deps.randomHex(3)}`;
        const result = await repo.createSharedTeamAtomically({ teamId, membershipId, userId, name, slug,
          description: description ?? null, avatarUrl: avatarUrl ?? null, now: createdAt,
          maxOwned: MAX_TEAMS_CREATED_PER_USER, maxJoined: MAX_TEAMS_JOINED_PER_USER });
        if (result === "collision") {
          continue;
        }
        created = result === "created";
        break;
      }
      if (!created) {
        const current = await repo.getUserTeamCounts({ userId, now: now() });
        // A raced join cap wins diagnosis, matching the original post-insert failure policy.
        checkJoinCapacity(current.teamsJoined);
        checkOwnedCapacity(current.teamsOwned);
        throw new ActionError("ERROR", { key: "Client.Dashboard.Teams.errorSlugGeneration" });
      }
      await effects.recordAccountWorkspaceFact({ analytics, fact: { kind: "workspace_created", workspaceId: teamId,
        workspaceType: "shared", intent: "explicit_creation", occurredAt: now().getTime() } });
      await effects.updateAllSessionsOfUser(userId);
      return { id: teamId, kind: "shared", name, slug, description: description ?? null, avatarUrl: avatarUrl ?? null,
        role: { id: SYSTEM_ROLES_ENUM.OWNER, name: SYSTEM_ROLES_ENUM.OWNER } };
    },
    async renameTeam({ teamId, name }) {
      const session = await access.requireTeamPermission({ teamId, permission: TEAM_PERMISSIONS.EDIT_TEAM_SETTINGS });
      const team = await administration.applyTeamRename({ teamId, name, actingUserId: session.userId });
      const membership = await access.getActiveTeamMembership({ teamId, userId: session.userId });
      return { id: team.id, kind: getWorkspaceKind(team), name: team.name, slug: team.slug, description: team.description,
        avatarUrl: team.avatarUrl, role: { id: membership?.roleId ?? "", name: membership?.roleName ?? "" } };
    },
    ...createTeamCallerReader({ repo, access, now }),
    async getTeamMemberManagementData(teamId) {
      const session = await access.requireTeamPermission({ teamId, permission: TEAM_PERMISSIONS.ACCESS_DASHBOARD });
      const membership = await access.getActiveTeamMembership({ teamId, userId: session.userId });
      const canManage = Boolean(membership?.permissions.includes(TEAM_PERMISSIONS.INVITE_MEMBERS));
      const [members, pending, roles] = await Promise.all([
        repo.listMembers(teamId),
        canManage ? repo.listPendingTeamInvitations({ teamId, now: now() }) : Promise.resolve([]),
        repo.listRoles(teamId),
      ]);
      const names = new Map(roles.map((role) => [role.id, role.name]));
      return { canRevokeInvitations: canManage,
        members: members.map((member) => ({ ...member, roleName: member.isSystemRole ? null : names.get(member.roleId) ?? null })),
        pendingInvitations: pending.map((invitation) => ({ ...invitation, isSystemRole: Boolean(invitation.isSystemRole),
          roleName: invitation.isSystemRole ? null : names.get(invitation.roleId) ?? null })),
      };
    },
    async removeTeamMember(input) {
      await access.requireTeamPermission({ teamId: input.teamId, permission: TEAM_PERMISSIONS.REMOVE_MEMBERS });
      return administration.deleteTeamMembership(input);
    },
    async getPendingInvitationsForCurrentUser() {
      const session = await access.requireVerifiedEmail();
      const email = requireNormalizedTeamActorEmail(session);
      return repo.listPendingUserInvitations({ email, now: now() });
    },
    async listTeamRoles(teamId) {
      const session = await access.requireTeamPermission({ teamId, permission: TEAM_PERMISSIONS.ACCESS_DASHBOARD });
      const membership = await access.getActiveTeamMembership({ teamId, userId: session.userId });
      if (membership?.kind === "personal") {
        return [{ roleId: SYSTEM_ROLES_ENUM.OWNER, name: null, isSystemRole: true, isAssignable: false, permissions: membership.permissions }];
      }
      const roles = await repo.listRoles(teamId);
      const enabled = deps.sharedCreationEnabled();
      return [
        ...Object.entries(SYSTEM_ROLE_PERMISSIONS).map(([roleId, permissions]) => ({ roleId, name: null, isSystemRole: true,
          isAssignable: enabled && roleId !== SYSTEM_ROLES_ENUM.OWNER, permissions: [...permissions] })),
        ...roles.map((role) => ({ roleId: role.id, name: role.name, isSystemRole: false, isAssignable: enabled,
          permissions: filterActiveTeamPermissions(role.permissions) })),
      ];
    },
  };
  return service;
}

function checkCreateCapacity({ teamsOwned, teamsJoined }: { teamsOwned: number; teamsJoined: number }) {
  checkOwnedCapacity(teamsOwned);
  checkJoinCapacity(teamsJoined);
}
function checkOwnedCapacity(owned: number) {
  if (owned >= MAX_TEAMS_CREATED_PER_USER) {
    throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorCreateLimit", params: { max: MAX_TEAMS_CREATED_PER_USER } });
  }
}
function checkJoinCapacity(joined: number) {
  if (joined >= MAX_TEAMS_JOINED_PER_USER) {
    throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorJoinLimit", params: { max: MAX_TEAMS_JOINED_PER_USER } });
  }
}
