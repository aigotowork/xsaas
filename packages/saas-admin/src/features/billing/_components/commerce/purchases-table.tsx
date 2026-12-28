/** @aiPurpose Compare beneficiary, payment state and independent fulfillment counts for bounded purchases. */
"use client";
import { clientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProTable, type ProColumns } from "@ant-design/pro-components";
import { Space, Tag } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { PurchaseQueryRecord } from "@xsaas/saas-server/modules/billing/queries/commerce-contracts.ts";
import { commerceDate } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { CommerceStatus, TargetLink } from "./common";
import { CommerceRecordDialog } from "./record-dialog";

/** @aiPurpose Render one purchase per row with domain counts rather than inflated joined rows. @aiUsage Server-paged purchases; pagination belongs to CursorNavigation. */
export function PurchasesTable({ items, returnTo }: { items: PurchaseQueryRecord[]; returnTo: string }) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  const columns: ProColumns<PurchaseQueryRecord>[] = [
    { title: t.purchaseId(), key: "id", width: "var(--billing-purchase-id-width)", render: (_, row) => <CommerceRecordDialog kind="purchase" record={row} returnTo={returnTo} /> },
    { title: t.beneficiary(), key: "target", width: "var(--billing-purchase-target-width)", render: (_, row) => <TargetLink target={row.purchase.target} name={row.workspaceName} /> },
    { title: t.actor(), key: "actor", width: "var(--billing-purchase-actor-width)", render: (_, row) => <div>{row.actorEmail ?? row.purchase.actorId}</div> },
    { title: t.fixedProduct(), key: "product", width: "var(--billing-purchase-product-width)", render: (_, row) => <Link href={`/admin/billing/catalog/products/${encodeURIComponent(row.purchase.productRef.id)}/${row.purchase.productRef.revision}`}>{row.purchase.productRef.id}@{row.purchase.productRef.revision}</Link> },
    { title: t.status(), key: "status", width: "var(--billing-purchase-status-width)", render: (_, row) => <Space direction="vertical" size="small">
      <CommerceStatus value={row.purchase.status} />
      <Space wrap aria-label={t.fulfillmentCounts()}>{Object.entries(row.fulfillments).filter(([, count]) => count > 0).map(([value, count]) => <Tag key={value}>{t.state({ value })}: {count}</Tag>)}</Space>
      {row.reviewRequired && <Tag color="warning">{t.reviewRequired()}</Tag>}
      {row.paymentProcessingPending && <Tag color="warning">{t.paymentPending()}</Tag>}
    </Space> },
    { title: t.createdAt(), key: "created", width: "var(--billing-purchase-date-width)", render: (_, row) => <time className="billing-table-date" title={commerceDate(row.purchase.createdAt)} dateTime={commerceDate(row.purchase.createdAt)}>{commerceDate(row.purchase.createdAt).slice(0, 19).replace("T", " ")}</time> },
  ];
  return <ProTable<PurchaseQueryRecord> rowKey={(row) => row.purchase.id} className="billing-purchase-table" tableLayout="fixed" columns={columns} dataSource={items} search={false} pagination={false} options={false} scroll={{ x: 1100 }} locale={{ emptyText: t.empty() }} size="small" />;
}
