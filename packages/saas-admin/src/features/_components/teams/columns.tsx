"use client";
import { clientAdminTeamsMessages, clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useMemo } from "react";
import type { ProColumns } from "@ant-design/pro-components";
import { Space, Tag, Typography } from "antd";

import { ADMIN_TEAMS_PATH, ADMIN_USERS_PATH } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { getTeamsAction } from "@xsaas/app/generated/browser/administration.ts";
import { CopyActionsCell } from "../copy-actions-cell";
import { RelativeDateCell } from "../relative-date-cell";

export type Team = NonNullable<Awaited<ReturnType<typeof getTeamsAction>>["data"]>["teams"][number];

const WARNING_SUBSCRIPTION_STATUSES = new Set(["past_due", "unpaid", "canceled", "incomplete_expired"]);

/** @aiPurpose Render use team columns within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function useTeamColumns({ returnTo }: { returnTo: string }): ProColumns<Team>[] {
  const t = useMessages(clientAdminTeamsMessages);
  const tUsers = useMessages(clientAdminUsersMessages);
  return useMemo<ProColumns<Team>[]>(() => {
    function detailHref(team: Team) {
      return `${ADMIN_TEAMS_PATH}/${team.id}?${new URLSearchParams({ returnTo })}`;
    }
    return [
      {
        title: t.columnTeam(), key: "name",
        render: (_, team) => <Space direction="vertical" size={0}>
          <Link href={detailHref(team)}>{team.name}</Link>
          <Typography.Text type="secondary" code>{team.slug}</Typography.Text>
        </Space>,
      },
      { title: t.columnKind(), dataIndex: "kind", render: (_, team) => <Tag color={team.kind === "personal" ? "blue" : "default"}>{t.format(team.kind === "personal" ? "kindPersonal" : "kindShared")}</Tag> },
      {
        title: t.columnOwner(), key: "owners",
        render: (_, team) => <Space direction="vertical" size={0}>
          {team.owners.length ? team.owners.map((owner) => <Link key={owner.userId} href={`${ADMIN_USERS_PATH}/${owner.userId}`}>{owner.email || owner.name || owner.userId}</Link>) : t.none()}
        </Space>,
      },
      {
        title: t.columnMembers(), key: "members",
        render: (_, team) => <Space wrap size="small">
          {team.members.map((member) => <Link key={member.userId} href={`${ADMIN_USERS_PATH}/${member.userId}`}>{member.email || member.name || member.userId}</Link>)}
          {team.memberCount > team.members.length ? <Link href={detailHref(team)}>{t.moreMembers( { count: team.memberCount - team.members.length })}</Link> : null}
          {team.memberCount === 0 ? t.noMembers() : null}
        </Space>,
      },
      { title: t.columnSize(), dataIndex: "memberCount" },
      { title: t.columnPlan(), dataIndex: "planId", render: (_, team) => <Tag>{team.planId}</Tag> },
      {
        title: t.columnSubscription(), dataIndex: "subscriptionStatus",
        render: (_, team) => team.subscriptionStatus ? <Tag color={WARNING_SUBSCRIPTION_STATUSES.has(team.subscriptionStatus) ? "error" : "success"}>{tUsers.subscriptionStatus( { status: team.subscriptionStatus })}</Tag> : t.none(),
      },
      { title: t.columnCreated(), dataIndex: "createdAt", render: (_, team) => <RelativeDateCell value={team.createdAt} /> },
      { title: t.columnAction(), key: "actions", valueType: "option", render: (_, team) => <CopyActionsCell actions={[
        { label: t.copyTeamId(), value: team.id },
        { label: t.copySlug(), value: team.slug },
      ]} /> },
    ];
  }, [t.format, tUsers.format, returnTo]);
}
