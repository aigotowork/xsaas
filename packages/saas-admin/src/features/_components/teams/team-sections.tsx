"use client";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { useAdminRead } from "@xsaas/saas-admin/runtime/use-admin-read.ts";
import type { WorkspaceKind } from "@xsaas/app/config/constants/workspaces.ts";
import { AdminTeamApiKeys } from "./team-api-keys";
import { TeamInvitations } from "./team-invitations";
import { TeamMembersTable } from "./team-members-table";

// The roster can resolve hundreds of memberships; keep its query behind the local Suspense boundary.
/** @aiPurpose Suspend the roster, invitations and credential snapshot behind the team header. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function TeamSections({
  teamId,
  teamName,
  memberCount,
  kind,
}: {
  teamId: string;
  teamName: string;
  memberCount: number;
  kind: WorkspaceKind;
}) {
  const { members, invitations, apiKeys } = useAdminRead({ key: ["team-sections", teamId], read: (signal) => browserActionClient.getAdminTeamSections({ teamId }, { signal }) });

  return (
    <div className="grid gap-6">
      <TeamMembersTable
        kind={kind}
        teamId={teamId}
        teamName={teamName}
        members={members}
        memberCount={memberCount}
      />
      <TeamInvitations invitations={invitations} kind={kind} />
      <AdminTeamApiKeys teamId={teamId} apiKeys={apiKeys} />
    </div>
  );
}
