/** @aiPurpose Keep exception results primary and present sale blockers as an actionable collection. */
"use client";

import { ProTable, type ProColumns } from "@ant-design/pro-components";
import { Card, Space, Tag, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { clientAdminBillingCatalogConsoleMessages, clientAdminBillingWorkbenchConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { BillingExceptionCategory } from "@xsaas/saas-server/modules/billing/queries/exceptions/contracts.ts";
import type { readAdminBillingWorkbench } from "@xsaas/saas-server/modules/administration/billing/console/workbench.ts";
import { BILLING_EXCEPTION_POLICY } from "@xsaas/saas-server/modules/billing/queries/exceptions/selector.ts";
import { commerceDate } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { AdminHelpPopover } from "../../_components/console/admin-help-popover";
import "../_components/billing-console.css";

/** @aiPurpose Display the selected exception population with its interpretation available locally. @aiUsage Keep the same observedAt used by the server query. */
export function WorkbenchResultHeading({ category, observedAt }: { category: BillingExceptionCategory; observedAt: number }) {
  const t = useMessages(clientAdminBillingWorkbenchConsoleMessages);
  return <div className="billing-result-toolbar">
    <h2 className="billing-result-heading">{t.format(category)}</h2>
    <AdminHelpPopover title={t.coverageTitle()}>
      <Typography.Paragraph>{t.observedAt()}: {commerceDate(observedAt)}</Typography.Paragraph>
      <Typography.Paragraph>{t.coverage()} {t.windowHelp()}</Typography.Paragraph>
      <Typography.Paragraph>{t.policy({
        fulfillment: BILLING_EXCEPTION_POLICY.fulfillmentDelayMs / 60_000,
        payment: BILLING_EXCEPTION_POLICY.paymentDelayMs / 60_000,
        usage: BILLING_EXCEPTION_POLICY.usageStaleMs / 60_000,
      })}</Typography.Paragraph>
    </AdminHelpPopover>
  </div>;
}

/** @aiPurpose Identify blocked sales, their fixed products and the configuration needed to resolve them. @aiUsage Only sales already selected by the readiness service. */
export function SalesBlockers({ sales }: { sales: WorkbenchData["sales"] }) {
  const t = useMessages(clientAdminBillingWorkbenchConsoleMessages);
  const catalog = useMessages(clientAdminBillingCatalogConsoleMessages);
  const columns: ProColumns<WorkbenchData["sales"][number]>[] = [
    { title: t.sales(), dataIndex: "id" },
    { title: catalog.products(), key: "product", render: (_, sale) => <Link href={`/admin/billing/catalog/products/${encodeURIComponent(sale.product.id)}/${sale.product.revision}`}>{sale.product.id}@{sale.product.revision}</Link> },
    { title: catalog.readiness(), key: "readiness", render: (_, sale) => <Space><Tag color="warning">{catalog.format(sale.readiness.status)}</Tag>{sale.readiness.status !== "ready" && <AdminHelpPopover title={catalog.readiness()}>{catalog.format(sale.readiness.code)}</AdminHelpPopover>}</Space> },
  ];
  return <Card size="small" title={<Space>{t.salesTitle()}<Tag>{sales.length}</Tag><AdminHelpPopover title={t.salesTitle()}>{t.salesDescription()}</AdminHelpPopover></Space>} extra={<Link href="/admin/billing/catalog/bindings">{catalog.bindings()}</Link>}>
    {sales.length === 0 ? <Typography.Text type="secondary">{t.salesEmpty()}</Typography.Text> :
      <ProTable rowKey="id" size="small" columns={columns} dataSource={sales} search={false} options={false} pagination={false} scroll={{ x: true }} />}
  </Card>;
}

type WorkbenchData = Awaited<ReturnType<typeof readAdminBillingWorkbench>>;
