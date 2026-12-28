/** @aiPurpose Keep native purchases and legacy team mirrors distinct in subscription investigations. */
"use client";
import { clientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProTable, type ProColumns } from "@ant-design/pro-components";
import { Space, Tag, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { SubscriptionQueryRecord } from "@xsaas/saas-server/modules/billing/queries/commerce-contracts.ts";
import { commerceDate, commerceHref } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { CommerceStatus, TargetLink } from "./common";
import { CommerceRecordDialog } from "./record-dialog";

/** @aiPurpose Reveal source and missing relationships rather than inventing a unified subscription mirror. @aiUsage Native server-paged subscription records. */
export function SubscriptionsTable({ items, returnTo }: { items: SubscriptionQueryRecord[]; returnTo: string }) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  const columns: ProColumns<SubscriptionQueryRecord>[] = [
    { title: t.subscriptionId(), key: "subscription", width: "var(--billing-subscription-summary-width)", render: (_, row) => <Space direction="vertical" size="small">
      <CommerceRecordDialog kind="subscription" record={row} returnTo={returnTo} />
      <Space wrap><Tag>{row.source === "native_purchase" ? t.native() : t.legacy()}</Tag><CommerceStatus value={row.status} /></Space>
    </Space> },
    { title: t.beneficiary(), key: "target", width: "var(--billing-subscription-target-width)", render: (_, row) => <TargetLink target={row.target} /> },
    { title: t.purchaseRelation(), key: "purchase", width: "var(--billing-subscription-purchase-width)", render: (_, row) => row.purchaseId ? <Link href={commerceHref({ pathname: `/admin/billing/purchases/${encodeURIComponent(row.purchaseId)}`, query: { returnTo } })}>{row.purchaseId}</Link> : <Typography.Text type="secondary">{t.relationUnknown()}</Typography.Text> },
    { title: t.accessExpiresAt(), key: "expires", width: "var(--billing-subscription-expiry-width)", render: (_, row) => commerceDate(row.accessExpiresAt) },
  ];
  return <ProTable<SubscriptionQueryRecord> rowKey="id" className="billing-subscription-table" tableLayout="fixed" columns={columns} dataSource={items} search={false} pagination={false} options={false} scroll={{ x: 840 }} locale={{ emptyText: t.empty() }} size="small" />;
}
