"use client";
import { clientAdminTeamsMessages, clientAdminUserDetailMessages, clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, App, Card, Space, Table, Tag, Typography } from "antd";
import type { TableColumnsType } from "antd";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useState } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { ADMIN_TEAMS_PATH } from "@xsaas/app/config/constants.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { AdminTeamMembership } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { formatTeamRoleLabel } from "@xsaas/saas-server/modules/teams/policy/index.ts";
import { removeUserFromTeamAction } from "@xsaas/app/generated/browser/administration.ts";
import { RelativeDateCell } from "../relative-date-cell";
import { RemoveTeamMemberControl } from "../remove-team-member-control";

/** @aiPurpose Render user teams within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function UserTeams({ userId, teams }: { userId: string; teams: AdminTeamMembership[] }) {
  const t = useMessages(clientAdminUserDetailMessages);
  const tWorkspace = useMessages(clientAdminTeamsMessages);
  const tTeams = useMessages(clientDashboardTeamsMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const { executeAsync: removeFromTeam } = useAction(removeUserFromTeamAction, {
    onError: ({ error: actionError }) => {
      const text = actionError.serverError?.message || t.toastRemoveTeamError();
      setError(text);
      void message.error(text);
    },
    onSuccess: () => {
      setError(null);
      setSuccess(true);
      void message.success(t.toastRemoveTeamSuccess());
      router.refresh();
    },
  });
  const columns: TableColumnsType<AdminTeamMembership> = [
    { title: t.columnTeam(), key: "team", render: (_, membership) => <Space direction="vertical" size={0}><Link href={`${ADMIN_TEAMS_PATH}/${membership.teamId}`}>{membership.teamName}</Link><Typography.Text type="secondary" code>{membership.teamSlug}</Typography.Text></Space> },
    { title: tWorkspace.columnKind(), dataIndex: "kind", render: (kind: AdminTeamMembership["kind"]) => <Tag color={kind === "personal" ? "blue" : "default"}>{tWorkspace.format(kind === "personal" ? "kindPersonal" : "kindShared")}</Tag> },
    { title: t.columnRole(), key: "role", render: (_, member) => formatTeamRoleLabel({ member, translate: tTeams.format }) },
    { title: t.columnJoined(), dataIndex: "joinedAt", render: (value: Date | null) => <RelativeDateCell value={value} emptyLabel={t.notJoined()} /> },
    { title: t.columnStatus(), dataIndex: "isActive", render: (active: boolean) => <Tag color={active ? "success" : "error"}>{t.format(active ? "statusActive" : "statusInactive")}</Tag> },
    { title: t.columnAction(), key: "actions", render: (_, membership) => <RemoveTeamMemberControl member={membership} kind={membership.kind} removeLabel={t.removeFromTeam()} pendingLabel={t.removing()} title={t.removeFromTeamTitle()} description={t.removeFromTeamDescription( { team: membership.teamName })}
      onRemove={async () => { setError(null); setSuccess(false); const result = await removeFromTeam({ userId, teamId: membership.teamId }); return Boolean(result?.data); }} /> },
  ];
  return <Card title={t.teamsTitle( { count: teams.length })}>
    <Typography.Paragraph>{t.teamsDescription()}</Typography.Paragraph>
    {error ? <Alert type="error" showIcon message={error} /> : null}
    {success ? <Alert type="success" showIcon message={t.toastRemoveTeamSuccess()} /> : null}
    <Table<AdminTeamMembership> rowKey="membershipId" columns={columns} dataSource={teams} pagination={false} locale={{ emptyText: t.teamsEmpty() }} scroll={{ x: 750 }} />
  </Card>;
}
