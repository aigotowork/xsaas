/** @aiPurpose Preserve non-revealing invitations and atomic acceptance through injected collaborators. */
import "server-only";
import { MAX_TEAMS_JOINED_PER_USER, TEAM_INVITATION_EXPIRY_DAYS } from "@xsaas/app/config/constants.ts";
import { TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { normalizeEmail } from "@xsaas/saas-server/contracts/validation.ts";
import { getWorkspaceKind } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { isMembershipCurrentlyActive } from "../policy/membership";
import { requirePermissionToAssignRole, resolveInvitationRole } from "./roles";
import { requireNormalizedTeamActorEmail } from "../policy/email";
import type { TeamService, InvitationAcceptance, TeamServiceDependencies } from "../contracts";
import type { TeamActor } from "../model/index";
import type { MembershipAcceptanceWrite, StoredInvitation } from "@xsaas/saas-server/modules/teams/repository/index.ts";

import type { AccountWorkspaceAttribution } from "@xsaas/saas-server/modules/analytics/producers/account-workspace/index.ts";

type InvitationOperations = Pick<TeamService, "inviteUserToTeam" | "acceptTeamInvitationByToken" | "acceptTeamInvitationById" | "revokeTeamInvitation">;
const INVITE_SUCCESS = { success: true } as const;

/** @aiPurpose Preserve the team operation policy at its native boundary. @aiUsage Internal team-service composition with the same explicit collaborators. */
export function createInvitationOperations(deps: TeamServiceDependencies): InvitationOperations {
  const { repo, access, effects, invitations, now } = deps;
  return {
    async inviteUserToTeam({ teamId, email: rawEmail, roleId, isSystemRole = true, analytics }) {
      const session = await access.requireTeamPermission({ teamId, permission: TEAM_PERMISSIONS.INVITE_MEMBERS });
      if (!deps.sharedCreationEnabled()) {
        throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorTeamPermissionRequired" });
      }
      const email = normalizeEmail(rawEmail);
      const role = await resolveInvitationRole({ repo, teamId, roleId, isSystemRole });
      await requirePermissionToAssignRole({ access, session, teamId, role });
      const team = await repo.getTeam(teamId);
      if (!team) {
        throw new ActionError("NOT_FOUND", { key: "Client.Dashboard.Teams.errorTeamNotFound" });
      }
      const seats = await invitations.getSeats({ workspaceId: teamId, team });
      const copy = await invitations.getInvitationCopy();
      if (await invitations.isEmailBlocked(email)) {
        return INVITE_SUCCESS;
      }
      const requestKey = deps.randomId();
      const token = deps.generateInvitationToken();
      const tokenHash = await deps.hashInvitationToken(token);
      const requestedAt = now();
      const expiresAt = new Date(requestedAt.getTime());
      expiresAt.setDate(expiresAt.getDate() + TEAM_INVITATION_EXPIRY_DAYS);
      const send = () => invitations.sendInvitation({ email, invitationToken: token,
        operation: { source: { kind: "team-invitation", id: teamId }, requestKey, requestedAt: requestedAt.toISOString() },
        contentExpiresAt: expiresAt.toISOString(), teamName: team.name || copy.teamFallbackName,
        inviterName: `${session.user.firstName || ""} ${session.user.lastName || ""}`.trim() || session.user.email || copy.teamOwnerFallback,
        locale: copy.locale });
      const existing = await repo.findPendingInvitation({ teamId, email });
      if (existing) {
        if (existing.expiresAt && existing.expiresAt > requestedAt) {
          await repo.replacePendingInvitation({ id: existing.id, teamId, email, ...role, tokenHash, invitedBy: session.userId, expiresAt, now: requestedAt });
          await send();
          return INVITE_SUCCESS;
        }
        await repo.deleteInvitation(existing.id);
      }
      const invitationId = `tinv_${deps.randomId()}`;
      const result = await repo.insertInvitationWithinSeatCap({ invitation: { id: invitationId, teamId, email, ...role,
        tokenHash, invitedBy: session.userId, expiresAt, now: requestedAt }, seats });
      if (result === "collision") {
        // The competing request owns the only live token; never send this request's losing token.
        return INVITE_SUCCESS;
      }
      if (result === "capacity") {
        throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.seatLimitReached", params: { seats: String(seats) } });
      }
      await effects.recordAccountWorkspaceFact({ analytics, fact: { kind: "invitation_created", invitationId,
        workspaceType: getWorkspaceKind(team), roleId: role.roleId, isSystemRole: role.isSystemRole, occurredAt: requestedAt.getTime() } });
      await send();
      return INVITE_SUCCESS;
    },
    async acceptTeamInvitationByToken({ token, analytics }) {
      const session = await access.requireVerifiedEmail();
      const tokenHash = await deps.hashInvitationToken(token);
      const invitation = await repo.findInvitation({ tokenHash });
      return acceptResolvedInvitation({ deps, invitation, session, analytics });
    },
    async acceptTeamInvitationById({ invitationId, analytics }) {
      const session = await access.requireVerifiedEmail();
      const email = requireNormalizedTeamActorEmail(session);
      const invitation = await repo.findInvitation({ invitationId, email });
      return acceptResolvedInvitation({ deps, invitation, session, analytics });
    },
    async revokeTeamInvitation(input) {
      await access.requireTeamPermission({ teamId: input.teamId, permission: TEAM_PERMISSIONS.INVITE_MEMBERS });
      if (!await repo.revokePendingInvitation(input)) {
        throw new ActionError("NOT_FOUND", { key: "Client.Dashboard.Teams.errorInvitationNotFound" });
      }
      return { success: true };
    },
  };
}

async function acceptResolvedInvitation({ deps, invitation, session, analytics }: {
  deps: TeamServiceDependencies; invitation: StoredInvitation | undefined; session: TeamActor; analytics?: AccountWorkspaceAttribution;
}): Promise<InvitationAcceptance> {
  const { repo, effects, now } = deps;
  if (!invitation) {
    throw new ActionError("NOT_FOUND", { key: "Client.Dashboard.Teams.errorInvitationNotFound" });
  }
  if (!deps.sharedCreationEnabled() || getWorkspaceKind(invitation.team) === "personal") {
    throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorTeamPermissionRequired" });
  }
  if (invitation.expiresAt && invitation.expiresAt < now()) {
    throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Teams.errorInvitationExpired" });
  }
  if (invitation.acceptedAt) {
    throw new ActionError("CONFLICT", { key: "Client.Dashboard.Teams.errorInvitationAlreadyAccepted" });
  }
  const email = requireNormalizedTeamActorEmail(session);
  if (email !== normalizeEmail(invitation.email)) {
    throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorInvitationWrongEmail" });
  }
  await deps.invitations.assertEmailNotBlocked({ email, messageKey: "Client.Dashboard.Teams.errorInvitationEmailNotAllowed" });
  const existing = await repo.findMembership({ teamId: invitation.teamId, userId: session.userId });
  if (existing && isMembershipCurrentlyActive({ ...existing, now: now() })) {
    await repo.markInvitationAccepted({ invitationId: invitation.id, userId: session.userId, now: now() });
    throwAlreadyOnTeam();
  }
  const role = await resolveInvitationRole({ repo, teamId: invitation.teamId, roleId: invitation.roleId, isSystemRole: Boolean(invitation.isSystemRole) });
  const acceptedAt = now();
  const write = { invitation, userId: session.userId, ...role, now: acceptedAt, maxJoined: MAX_TEAMS_JOINED_PER_USER };
  await acceptInvitationMembership({ deps, write, existing: Boolean(existing) });
  await effects.recordAccountWorkspaceFact({ analytics, fact: { kind: "invitation_accepted", invitationId: invitation.id,
    workspaceType: getWorkspaceKind(invitation.team), roleId: role.roleId, isSystemRole: role.isSystemRole, occurredAt: acceptedAt.getTime() } });
  await effects.updateAllSessionsOfUser(session.userId);
  return { success: true, teamId: invitation.teamId, teamSlug: invitation.team.slug };
}
function throwAlreadyOnTeam(): never {
  throw new ActionError("CONFLICT", { key: "Client.Dashboard.Teams.errorAlreadyOnTeam" });
}
function throwJoinLimit(): never {
  throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorJoinLimit", params: { max: MAX_TEAMS_JOINED_PER_USER } });
}

async function acceptInvitationMembership({ deps, write, existing }: {
  deps: TeamServiceDependencies; write: MembershipAcceptanceWrite; existing: boolean;
}): Promise<void> {
  const { repo, access } = deps;
  const { invitation, userId } = write;
  if (existing) {
    if (!await repo.reactivateMembershipAtomically(write)) {
      if (await access.getActiveTeamMembership({ teamId: invitation.teamId, userId })) {
        throwAlreadyOnTeam();
      }
      throwJoinLimit();
    }
  } else {
    const result = await repo.acceptInvitationAtomically({ ...write, membershipId: `tmem_${deps.randomId()}` });
    if (result === "collision") {
      throwAlreadyOnTeam();
    }
    if (result === "capacity") {
      throwJoinLimit();
    }
  }
}
