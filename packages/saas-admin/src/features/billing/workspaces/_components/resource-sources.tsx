/** @aiPurpose Show durable grant sources across a workspace without inventing cross-resource current totals. */
"use client";
import { clientAdminBillingAssetsConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProForm, ProFormText, ProTable, type ProColumns } from "@ant-design/pro-components";
import { Alert, Space } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link, useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { BillingQueryPage, BillingQueryTime } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import type { GrantRecord } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import { operationsHref } from "@xsaas/saas-server/modules/administration/billing/console/assets-navigation.ts";

/** @aiPurpose Read sources at workspace including resources grain; inspect current state at an exact target. @aiUsage Workspace including-resource view. */
export function ResourceSources({ workspaceId, page, cursor, time }: { workspaceId: string; page: BillingQueryPage<GrantRecord>; cursor?: string; time?: BillingQueryTime }) {
  const t = useMessages(clientAdminBillingAssetsConsoleMessages);
  const router = useRouter();
  const base = `/admin/billing/workspaces/${encodeURIComponent(workspaceId)}`;
  function href(nextCursor?: string) {
    return `${base}?${new URLSearchParams({ scope: "resources", ...(time ? { from: new Date(time.from).toISOString(), until: new Date(time.until).toISOString() } : {}), ...(nextCursor ? { cursor: nextCursor } : {}) })}`;
  }
  const columns: ProColumns<GrantRecord>[] = [
    { title: t.grantId(), dataIndex: "grantId" },
    { title: t.scope(), render: (_, row) => <Link href={`${base}?${new URLSearchParams(row.target.resource ? { resourceKind: row.target.resource.kind, resourceId: row.target.resource.id } : {})}`}>{row.target.resource ? `${row.target.resource.kind}:${row.target.resource.id}` : t.workspace()}</Link> },
    { title: t.definition(), render: (_, row) => `${row.definition.id}@${row.definition.revision}` },
    { title: t.amount(), dataIndex: "amount" }, { title: t.unit(), dataIndex: "unit" },
    { title: t.source(), render: (_, row) => `${row.sourceKind} / ${row.sourceId}` },
    { title: t.expiresAt(), render: (_, row) => row.expiresAt === null ? t.noExpiry() : new Date(row.expiresAt).toISOString() },
  ];
  return <>
    <Alert type="info" message={t.resourcesHelp()} description={t.timeHelp()} showIcon />
    <ProForm<{ from?: string; until?: string }> layout="inline" key={href()} initialValues={{ from: time ? new Date(time.from).toISOString().slice(0, 16) : undefined, until: time ? new Date(time.until).toISOString().slice(0, 16) : undefined }}
      submitter={{ searchConfig: { submitText: t.filter(), resetText: t.reset() } }} onFinish={async (values) => {
        router.push(`${base}?${new URLSearchParams({ scope: "resources", from: values.from ?? "", until: values.until ?? "" })}`);
        return true;
      }}>
      <ProFormText name="from" label={t.from()} fieldProps={{ type: "datetime-local" }} />
      <ProFormText name="until" label={t.until()} fieldProps={{ type: "datetime-local" }} />
    </ProForm>
    <Link href={operationsHref({ input: { scope: { kind: "workspace", workspaceId, includeResources: true } } })}>{t.operationsTitle()}</Link>
    <ProTable<GrantRecord> rowKey="grantId" headerTitle={t.sources()} dataSource={page.items} columns={columns} search={false} pagination={false} options={false} scroll={{ x: "max-content" }} locale={{ emptyText: t.empty() }} />
    <Space>{cursor && <Link href={href()}>{t.first()}</Link>}{page.nextCursor && <Link href={href(page.nextCursor)}>{t.next()}</Link>}</Space>
  </>;
}
