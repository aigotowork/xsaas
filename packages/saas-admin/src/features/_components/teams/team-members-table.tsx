"use client";
import { clientAdminTeamsMessages, clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, App, Card, Space, Table, Tag, Typography } from "antd";
import type { TableColumnsType } from "antd";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useState } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { ADMIN_USERS_PATH } from "@xsaas/app/config/constants.ts";
import type { WorkspaceKind } from "@xsaas/app/config/constants/workspaces.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { AdminTeamMember, AdminTeamSectionList } from "@xsaas/saas-server/modules/administration/teams/index.ts";
import { formatTeamRoleLabel } from "@xsaas/saas-server/modules/teams/policy/index.ts";
import { adminRemoveTeamMemberAction } from "@xsaas/app/generated/browser/administration.ts";
import { RelativeDateCell } from "../relative-date-cell";
import { RemoveTeamMemberControl } from "../remove-team-member-control";

/** @aiPurpose Render team members table within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function TeamMembersTable({ teamId, teamName, members, memberCount, kind }: {
  teamId: string;
  teamName: string;
  members: AdminTeamSectionList<AdminTeamMember>;
  memberCount: number;
  kind: WorkspaceKind;
}) {
  const t = useMessages(clientAdminTeamsMessages);
  const tTeams = useMessages(clientDashboardTeamsMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const { executeAsync: removeMember } = useAction(adminRemoveTeamMemberAction, {
    onError: ({ error: actionError }) => {
      const text = actionError.serverError?.message || t.toastRemoveMemberError();
      setError(text);
      void message.error(text);
    },
    onSuccess: () => {
      setError(null);
      setSuccess(true);
      void message.success(t.toastRemoveMemberSuccess());
      router.refresh();
    },
  });
  const columns: TableColumnsType<AdminTeamMember> = [
    { title: t.columnUser(), key: "user", render: (_, member) => <Space direction="vertical" size={0}><Link href={`${ADMIN_USERS_PATH}/${member.userId}`}>{member.email || member.userId}</Link>{member.name ? <Typography.Text type="secondary">{member.name}</Typography.Text> : null}</Space> },
    { title: t.columnRole(), key: "role", render: (_, member) => formatTeamRoleLabel({ member, translate: tTeams.format }) },
    { title: t.columnJoined(), dataIndex: "joinedAt", render: (value: Date | null) => <RelativeDateCell value={value} emptyLabel={t.notJoined()} /> },
    { title: t.columnStatus(), dataIndex: "isActive", render: (active: boolean) => <Tag color={active ? "success" : "error"}>{t.format(active ? "statusActive" : "statusInactive")}</Tag> },
    { title: t.columnAction(), key: "actions", render: (_, member) => <RemoveTeamMemberControl member={member} kind={kind} removeLabel={t.removeMember()} pendingLabel={t.removingMember()} title={t.removeMemberTitle()} description={t.removeMemberDescription( { user: member.email || member.userId, team: teamName })}
      onRemove={async () => { setError(null); setSuccess(false); const result = await removeMember({ teamId, userId: member.userId }); return Boolean(result?.data); }} /> },
  ];
  return <Card title={t.membersTitle( { count: memberCount })}>
    <Typography.Paragraph>{members.hasMore ? t.membersTruncated( { count: members.items.length, total: memberCount }) : t.membersDescription()}</Typography.Paragraph>
    {error ? <Alert type="error" showIcon message={error} /> : null}
    {success ? <Alert type="success" showIcon message={t.toastRemoveMemberSuccess()} /> : null}
    <Table<AdminTeamMember> rowKey="membershipId" columns={columns} dataSource={members.items} pagination={false} locale={{ emptyText: t.membersEmpty() }} scroll={{ x: 650 }} />
  </Card>;
}
