/** @aiPurpose Investigate bounded fulfillment execution without equating future plans with delivery. */
"use client";
import { clientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProTable, type ProColumns } from "@ant-design/pro-components";
import { Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { FulfillmentQueryRecord } from "@xsaas/saas-server/modules/billing/queries/commerce-contracts.ts";
import { commerceDate, commerceHref } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { CommerceStatus, TargetLink } from "./common";
import { CommerceRecordDialog } from "./record-dialog";

/** @aiPurpose Show exact effects, schedule, attempt count and actual grant references. @aiUsage Collection and purchase detail independently paged effect rows. */
export function FulfillmentsTable({ items, returnTo }: { items: FulfillmentQueryRecord[]; returnTo: string }) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  const columns: ProColumns<FulfillmentQueryRecord>[] = [
    { title: t.fulfillmentId(), dataIndex: "id", render: (_, row) => <CommerceRecordDialog kind="fulfillment" record={row} returnTo={returnTo} /> },
    { title: t.beneficiary(), key: "target", render: (_, row) => <TargetLink target={row.target} /> },
    { title: t.source(), key: "source", render: (_, row) => row.effect.sourceKind === "purchase" ? <Link href={commerceHref({ pathname: `/admin/billing/purchases/${encodeURIComponent(row.sourceId)}`, query: { returnTo } })}>{row.sourceId}</Link> : <div>{t.manual()}<br /><Typography.Text code>{row.sourceId}</Typography.Text></div> },
    { title: t.effect(), key: "effect", render: (_, row) => <div>{row.effect.packageRef.id}@{row.effect.packageRef.revision}<br />{row.effect.effect.id}<br />{t.effectKind( { value: row.effect.effect.kind })}</div> },
    { title: t.executionState(), dataIndex: "status", render: (_, row) => <CommerceStatus value={row.status} /> },
    { title: t.phase(), key: "phase", render: (_, row) => t.phaseValue( { value: row.phase }) },
    { title: t.dueAt(), key: "due", render: (_, row) => commerceDate(row.dueAt) },
    { title: t.actualGrant(), dataIndex: "grantId", copyable: true },
  ];
  return <ProTable<FulfillmentQueryRecord> rowKey="id" columns={columns} dataSource={items} search={false} pagination={false} options={false} scroll={{ x: true }} locale={{ emptyText: t.empty() }} size="small" />;
}
