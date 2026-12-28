/** @aiPurpose Describe the user inventory through its action DTO and contextual object links. */
"use client";
import { clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useMemo } from "react";
import type { ProColumns } from "@ant-design/pro-components";
import { Tag } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { CopyActionsCell } from "../copy-actions-cell";
import { RelativeDateCell } from "../relative-date-cell";
import type { getUsersAction } from "@xsaas/app/generated/browser/administration.ts";

type User = NonNullable<Awaited<ReturnType<typeof getUsersAction>>["data"]>["users"][number];

/** @aiPurpose Keep identity, access status and copy actions visible in a user collection. @aiUsage Supply the current list query so object links retain the return scope. */
export function useUsersColumns({ listQuery }: { listQuery: string }): ProColumns<User>[] {
  const t = useMessages(clientAdminUsersMessages);
  return useMemo<ProColumns<User>[]>(() => {
    function userHref(user: User) {
      return `/admin/users/${user.id}${listQuery ? `?${listQuery}` : ""}`;
    }

    return [
      {
        title: t.email(), dataIndex: "email", key: "email",
        render: (_, user) => <Link href={userHref(user)}>{user.email || t.noEmail()}</Link>,
      },
      {
        title: t.name(), dataIndex: "name", key: "name",
        render: (_, user) => user.name ? <Link href={userHref(user)}>{user.name}</Link> : t.notProvided(),
      },
      {
        title: t.columnRole(), dataIndex: "role", key: "role",
        render: (_, user) => <Tag color={user.role === "admin" ? "blue" : undefined}>{t.role( { role: user.role })}</Tag>,
      },
      {
        title: t.status(), dataIndex: "status", key: "status",
        render: (_, user) => user.bannedAt
          ? <Tag color="error">{t.banned()}</Tag>
          : <Tag color={user.status === "active" ? "success" : "warning"}>{t.accountStatus( { status: user.status })}</Tag>,
      },
      {
        title: t.created(), dataIndex: "createdAt", key: "createdAt",
        render: (_, user) => <RelativeDateCell value={user.createdAt} />,
      },
      {
        title: t.lastActive(), dataIndex: "lastActiveAt", key: "lastActiveAt",
        render: (_, user) => <RelativeDateCell value={user.lastActiveAt} emptyLabel={t.never()} />,
      },
      {
        title: t.listActions(), key: "actions", valueType: "option",
        render: (_, user) => <CopyActionsCell actions={[
          { label: t.copyId(), value: user.id },
          { label: t.copyEmail(), value: user.email || "" },
        ]} />,
      },
    ];
  }, [t.format, listQuery]);
}
