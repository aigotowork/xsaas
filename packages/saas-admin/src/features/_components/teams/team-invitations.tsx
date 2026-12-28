"use client";
import { clientAdminTeamsMessages, clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Card, Table, Typography } from "antd";
import type { TableColumnsType } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { WorkspaceKind } from "@xsaas/app/config/constants/workspaces.ts";
import type { AdminTeamInvitation, AdminTeamSectionList } from "@xsaas/saas-server/modules/administration/teams/index.ts";
import { formatTeamRoleLabel } from "@xsaas/saas-server/modules/teams/policy/index.ts";
import { RelativeDateCell } from "../relative-date-cell";

/** @aiPurpose Render team invitations within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function TeamInvitations({ invitations, kind }: { invitations: AdminTeamSectionList<AdminTeamInvitation>; kind: WorkspaceKind }) {
  const t = useMessages(clientAdminTeamsMessages);
  const tTeams = useMessages(clientDashboardTeamsMessages);
  const columns: TableColumnsType<AdminTeamInvitation> = [
    { title: t.columnEmail(), dataIndex: "email" },
    { title: t.columnRole(), key: "role", render: (_, member) => formatTeamRoleLabel({ member, translate: tTeams.format }) },
    { title: t.columnSent(), dataIndex: "createdAt", render: (value: Date) => <RelativeDateCell value={value} /> },
    { title: t.columnExpires(), dataIndex: "expiresAt", render: (value: Date) => <RelativeDateCell value={value} /> },
  ];
  return <Card title={t.invitationsTitle( { count: invitations.items.length, suffix: invitations.hasMore ? "+" : "" })}>
    <Typography.Paragraph>{invitations.hasMore ? t.invitationsTruncated( { count: invitations.items.length }) : t.invitationsDescription()}</Typography.Paragraph>
    {kind === "personal" ? <Alert type="info" showIcon message={t.personalInvitationsUnavailable()} /> : null}
    <Table<AdminTeamInvitation> rowKey="id" columns={columns} dataSource={invitations.items} pagination={false} locale={{ emptyText: t.invitationsEmpty() }} scroll={{ x: 600 }} />
  </Card>;
}
