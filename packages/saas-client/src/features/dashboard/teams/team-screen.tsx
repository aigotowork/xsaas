"use client";

import { Navigate, useParams } from "react-router";
import { clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { formatTeamRoleLabel } from "@xsaas/saas-server/modules/teams/policy/index.ts";
import { isSharedWorkspaceCreationEnabled } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { PageHeader } from "../components/page-header";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@xsaas/ui/components/data-display/table.tsx";
import { Avatar, AvatarFallback, AvatarImage } from "@xsaas/ui/components/data-display/avatar.tsx";
import { formatDate } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { InviteMemberModal } from "./[teamSlug]/_components/invite-member-modal";
import { RenameTeamModal } from "./[teamSlug]/_components/rename-team-modal";
import { RemoveMemberButton } from "./[teamSlug]/_components/remove-member-button";
import { RevokeInvitationButton } from "./[teamSlug]/_components/revoke-invitation-button";
import { TeamApiKeys } from "./[teamSlug]/_components/team-api-keys";
import { useSessionStore } from "../../../runtime/state/session";
import { useHttpRead } from "../../../runtime/use-http-read";
import { HttpResource } from "../../../runtime/product-session";
import { getTeamManagementViewAction } from "@xsaas/app/generated/browser/workspaces.ts";

/** @aiPurpose Manage an admitted shared team's real members, invitations and keys.
 * @aiUsage Mount at /dashboard/teams/:teamSlug; each HTTP operation checks live membership and permissions. */
export function TeamScreen() {
  const { teamSlug } = useParams();
  const session = useSessionStore((state) => state.session);
  const selected = session?.teams?.find((team) => team.slug === teamSlug);
  if (!selected || selected.kind === "personal") {
    return <Navigate to="/dashboard" replace />;
  }
  return <TeamRead teamId={selected.id} />;
}

function TeamRead({ teamId }: { teamId: string }) {
  const state = useHttpRead({ key: `team:${teamId}`, workspaceId: teamId, read: (options) => getTeamManagementViewAction({ teamId }, options) });
  return <HttpResource state={state}>{(data) => <TeamView data={data} />}</HttpResource>;
}

function TeamView({ data }: { data: TeamManagementData }) {
  const { team, members: teamMembers, pendingInvitations, canRevokeInvitations } = data;
  const teamSlug = team.slug;
  const locale = useLocale();
  const t = useMessages(clientDashboardTeamsMessages);
  const session = useSessionStore((state) => state.session);
  const hasPermission = useSessionStore((state) => state.hasTeamPermission);
  const canInviteMembers = hasPermission(team.id, TEAM_PERMISSIONS.INVITE_MEMBERS);
  const canRemoveMembers = hasPermission(team.id, TEAM_PERMISSIONS.REMOVE_MEMBERS);
  const canEditTeamSettings = hasPermission(team.id, TEAM_PERMISSIONS.EDIT_TEAM_SETTINGS);
  const canManageApiKeys = hasPermission(team.id, TEAM_PERMISSIONS.MANAGE_API_KEYS);
  return (
    <>
      <PageHeader
        items={[
          {
            href: "/dashboard/teams",
            label: t.breadcrumb()
          },
          {
            href: `/dashboard/teams/${teamSlug}`,
            label: team.name
          }
        ]}
      />
      <div className="container mx-auto px-5 pb-12">
        <TeamSummary team={team} canEditTeamSettings={canEditTeamSettings} canInviteMembers={canInviteMembers} />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="col-span-3 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-6 border rounded-lg bg-card flex flex-col">
              <span className="text-sm font-medium text-muted-foreground">{t.yourRoleLabel()}</span>
              <span className="text-2xl font-bold capitalize">
                {session?.teams?.find(team2 => team2.id === team.id)?.role.name || t.memberRole()}
              </span>
            </div>
            <div className="p-6 border rounded-lg bg-card flex flex-col">
              <span className="text-sm font-medium text-muted-foreground">{t.created()}</span>
              <span className="text-2xl font-bold">{formatDate(team.createdAt, locale)}</span>
            </div>
          </div>
          <TeamMembersTable teamId={team.id} members={teamMembers} canRemoveMembers={canRemoveMembers} />
          <TeamInvitationsTable teamId={team.id} invitations={pendingInvitations} canRevokeInvitations={canRevokeInvitations} />
          {canManageApiKeys && <TeamApiKeys teamId={team.id} teamName={team.name} />}
        </div>
      </div>
    </>
  );
}

function TeamSummary({ team, canEditTeamSettings, canInviteMembers }: {
  team: TeamManagementData["team"]; canEditTeamSettings: boolean; canInviteMembers: boolean;
}) {
  const t = useMessages(clientDashboardTeamsMessages);
  return (
    <div className="flex justify-between items-start mb-8">
      <div className="flex items-center gap-4">
        <div className="space-y-2">
          <h1 className="text-4xl font-bold mt-4">{team.name}</h1>
          {team.description && (
            <p className="text-muted-foreground mt-2">{team.description}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-4">
        {canEditTeamSettings && (
          <RenameTeamModal
            teamId={team.id}
            currentName={team.name}
            trigger={
              <Button variant="outline">{t.renameTeam()}</Button>
            }
          />
        )}

        {canInviteMembers && isSharedWorkspaceCreationEnabled() && (
          <InviteMemberModal
            teamId={team.id}
            trigger={
              <Button>{t.inviteMembers()}</Button>
            }
          />
        )}

        {team.avatarUrl ? (
          <div className="h-16 w-16 rounded-md overflow-hidden">
            {/* oxlint-disable-next-line nextjs/no-img-element */}
            <img
              src={team.avatarUrl || ""}
              alt={t.avatarAlt( { name: team.name })}
              className="h-full w-full object-cover"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function TeamMembersTable({ teamId, members, canRemoveMembers }: {
  teamId: string; members: TeamManagementData["members"]; canRemoveMembers: boolean;
}) {
  const t = useMessages(clientDashboardTeamsMessages);
  const locale = useLocale();
  return (
    <div className="col-span-3 border rounded-lg p-6 bg-card">
      <h2 className="text-xl font-semibold mb-4">{t.teamMembers()}</h2>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t.columnMember()}</TableHead>
            <TableHead>{t.columnEmail()}</TableHead>
            <TableHead>{t.columnRole()}</TableHead>
            <TableHead>{t.columnJoined()}</TableHead>
            <TableHead>{t.columnStatus()}</TableHead>
            {canRemoveMembers && <TableHead className="text-right">{t.columnAction()}</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.length === 0 ? (
            <TableRow>
              <TableCell colSpan={canRemoveMembers ? 6 : 5} className="text-center py-6 text-muted-foreground">
                {t.noMembersFound()}
              </TableCell>
            </TableRow>
          ) : (
            members.map((member) => (
              <TableRow key={member.id}>
                <TableCell className="flex items-center gap-3">
                  <Avatar className="h-8 w-8">
                    <AvatarImage
                      src={member.user.avatar || ''}
                      alt={`${member.user.firstName || ''} ${member.user.lastName || ''}`}
                    />
                    <AvatarFallback>
                      {member.user.firstName?.[0]}{member.user.lastName?.[0]}
                    </AvatarFallback>
                  </Avatar>
                  <span>
                    {member.user.firstName} {member.user.lastName}
                  </span>
                </TableCell>
                <TableCell>{member.user.email}</TableCell>
                <TableCell className="capitalize">
                  {formatTeamRoleLabel({ member, translate: t.format })}
                </TableCell>
                <TableCell>
                  {member.joinedAt !== null
                    ? formatDate(member.joinedAt, locale)
                    : t.notJoined()}
                </TableCell>
                <TableCell>
                  {member.isActive
                    ? <span className="text-green-600 dark:text-green-400">{t.statusActive()}</span>
                    : <span className="text-red-600 dark:text-red-400">{t.statusInactive()}</span>}
                </TableCell>
                {canRemoveMembers && (
                  <TableCell className="text-right">
                    <RemoveMemberButton
                      teamId={teamId}
                      userId={member.userId}
                      memberName={`${member.user.firstName || ''} ${member.user.lastName || ''}`.trim() || member.user.email || ''}
                      isDisabled={member.isSystemRole && member.roleId === 'owner'}
                      tooltipText={t.ownerCannotBeRemoved()}
                    />
                  </TableCell>
                )}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

function TeamInvitationsTable({ teamId, invitations, canRevokeInvitations }: {
  teamId: string; invitations: TeamManagementData["pendingInvitations"]; canRevokeInvitations: boolean;
}) {
  const t = useMessages(clientDashboardTeamsMessages);
  const locale = useLocale();
  if (invitations.length === 0) {
    return null;
  }
  return (
    <div className="col-span-3 border rounded-lg p-6 bg-card">
      <h2 className="text-xl font-semibold mb-4">{t.pendingInvitationsTitle()}</h2>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t.columnEmail()}</TableHead>
            <TableHead>{t.columnRole()}</TableHead>
            <TableHead>{t.columnInvited()}</TableHead>
            <TableHead>{t.columnExpires()}</TableHead>
            <TableHead>{t.columnStatus()}</TableHead>
            {canRevokeInvitations && (
              <TableHead className="text-right">{t.columnAction()}</TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {invitations.map((invitation) => (
            <TableRow key={invitation.id}>
              <TableCell>{invitation.email}</TableCell>
              <TableCell className="capitalize">
                {formatTeamRoleLabel({ member: invitation, translate: t.format })}
              </TableCell>
              <TableCell>{formatDate(invitation.createdAt, locale)}</TableCell>
              <TableCell>{formatDate(invitation.expiresAt, locale)}</TableCell>
              <TableCell>{t.statusPending()}</TableCell>
              {canRevokeInvitations && (
                <TableCell className="text-right">
                  <RevokeInvitationButton
                    email={invitation.email}
                    invitationId={invitation.id}
                    teamId={teamId}
                  />
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

type TeamManagementData = NonNullable<Awaited<ReturnType<typeof getTeamManagementViewAction>>["data"]>;
