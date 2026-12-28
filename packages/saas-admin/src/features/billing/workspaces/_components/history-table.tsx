/** @aiPurpose Present native paged billing history with structured staff tables and contextual actions. */
"use client";
import { clientAdminBillingAssetsConsoleMessages, clientAdminBillingMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProTable } from "@ant-design/pro-components";
import { Collapse, Space } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { billingHistoryHref } from "@xsaas/saas-server/modules/administration/billing/history.ts";
import { billingHistoryRows, type AdminBillingHistory } from "@xsaas/saas-server/modules/administration/billing/presentation.ts";
import type { BillingAdminHistoryInput } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";
import { RevokeGrantForm } from "./recovery-form";

/** @aiPurpose Keep native cursor pagination and permit actions only on durable grants. @aiUsage Workspace history receives server results and stable command identities. */
export function BillingHistoryTable({ history, workspaceId, input, requestKeys }: {
  history: AdminBillingHistory;
  workspaceId: string;
  input: BillingAdminHistoryInput;
  requestKeys: Record<string, string>;
}) {
  const t = useMessages(clientAdminBillingMessages);
  const assetsT = useMessages(clientAdminBillingAssetsConsoleMessages);
  const { columns, rows } = billingHistoryRows({ history, workspaceId });
  return <>
    <ProTable<(typeof rows)[number]> rowKey="id" dataSource={rows} search={false} pagination={false} options={false} scroll={{ x: "max-content" }} locale={{ emptyText: t.empty() }} columns={[
      { title: t.id(), render: (_, row) => row.href ? <Link href={row.href}>{row.id}</Link> : row.id },
      ...columns.map((column, index) => ({ title: column === "upperBound" || column === "actualUsage" ? assetsT.format(column) : t.format(column),
        render: (_: unknown, row: (typeof rows)[number]) => row.status && index === 1 ? t.format(row.status) : column === "actualUsage" && row.values[index] === "—" ? assetsT.unknown() : String(row.values[index]) })),
      { title: t.details(), render: (_, row) => <Collapse items={[
        { key: "raw", label: assetsT.rawEvidence(), children: <pre className="max-h-72 max-w-lg overflow-auto" tabIndex={0}>{JSON.stringify(row.record, null, 2)}</pre> },
        ...(row.revocableGrant ? [{ key: "revoke", label: t.revoke(), children: <RevokeGrantForm {...row.revocableGrant} initialRequestKey={requestKeys[row.id]} /> }] : []),
      ]} /> },
    ]} />
    <Space wrap>
      {input.cursor && <Link href={billingHistoryHref({ workspaceId, input, changes: { cursor: undefined } })}>{assetsT.first()}</Link>}
      {history.nextCursor && <Link href={billingHistoryHref({ workspaceId, input, changes: { cursor: history.nextCursor } })}>{t.next()}</Link>}
    </Space>
  </>;
}
