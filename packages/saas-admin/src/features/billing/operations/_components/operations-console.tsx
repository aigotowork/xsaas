/** @aiPurpose Present real operation filters and independent reserved/actual usage with cursor navigation. */
"use client";
import { clientAdminBillingAssetsConsoleMessages, clientAdminBillingMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProFormText, ProFormSelect, ProFormDigit, ProTable, type ProColumns } from "@ant-design/pro-components";
import { Space, Tag } from "antd";
import { AdminHelpPopover } from "../../../_components/console/admin-help-popover";
import "../../_components/billing-console.css";
import { BillingQueryFilter } from "../../_components/query-filter";
import { renderBillingFilterCollapse } from "../../_components/filter-collapse";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link, useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { operationDetailHref, operationsHref } from "@xsaas/saas-server/modules/administration/billing/console/assets-navigation.ts";
import type { OperationQueryInput } from "@xsaas/saas-server/modules/billing/queries/operations/contracts.ts";
import type { BillingQueryScope } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import type { BillingQueryPage } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import type { UsageOperation } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";

/** @aiPurpose Use server results with explicit filters, never local page-only filtering. @aiUsage Operations RSC supplies canonical query and page. */
export function OperationsConsole({ input, page }: { input: OperationQueryInput; page: BillingQueryPage<UsageOperation> }) {
  const t = useMessages(clientAdminBillingAssetsConsoleMessages);
  const old = useMessages(clientAdminBillingMessages);
  const router = useRouter();
  const returnTo = operationsHref({ input });
  const columns: ProColumns<UsageOperation>[] = [
    { title: t.operationId(), dataIndex: "operationId", render: (_, row) => <Link href={operationDetailHref({ operationId: row.operationId, returnTo })}>{row.operationId}</Link> },
    { title: t.scope(), render: (_, row) => <Link href={`/admin/billing/workspaces/${encodeURIComponent(row.target.workspaceId)}?${new URLSearchParams(row.target.resource ? { resourceKind: row.target.resource.kind, resourceId: row.target.resource.id } : {})}`}>{row.target.workspaceId}{row.target.resource ? ` / ${row.target.resource.kind}:${row.target.resource.id}` : ""}</Link> },
    { title: t.businessOperation(), dataIndex: "businessOperation" },
    { title: t.meter(), render: (_, row) => <Link href={`/admin/billing/catalog/meters/${encodeURIComponent(row.meter.id)}/${row.meter.revision}`}>{row.meter.id}@{row.meter.revision}</Link> },
    { title: t.state(), render: (_, row) => <Tag>{old.format(row.state)}</Tag> },
    { title: t.upperBound(), dataIndex: "upperBound" },
    { title: t.actualUsage(), render: (_, row) => row.actualUsage ?? t.unknown() },
    { title: t.createdAt(), render: (_, row) => new Date(row.createdAt).toISOString() },
    { title: t.updatedAt(), render: (_, row) => new Date(row.updatedAt).toISOString() },
  ];
  const initial = operationFilterValues(input);
  return <>
    <BillingQueryFilter<Record<string, string | number>> className="billing-filters" defaultCollapsed collapseRender={renderBillingFilterCollapse} key={returnTo} layout="vertical" initialValues={initial}
      submitter={{ searchConfig: { submitText: t.filter(), resetText: t.reset() } }}
      onFinish={async (values) => {
        const query = new URLSearchParams();
        for (const [key, value] of Object.entries(values)) {
          if (value !== undefined && value !== "") {
            query.set(key, String(value));
          }
        }
        router.push(`/admin/billing/operations?${query}`);
        return true;
      }}>
      <ProFormSelect name="scope" label={t.scope()} options={(["platform", "workspace", "resources", "target"] as const).map((value) => ({ value, label: t.format(value) }))} allowClear={false} />
      <ProFormText name="workspaceId" label={t.workspaceId()} fieldProps={{ maxLength: 255 }} />
      <ProFormText name="resourceKind" label={t.resourceKind()} fieldProps={{ maxLength: 128 }} />
      <ProFormText name="resourceId" label={t.resourceId()} fieldProps={{ maxLength: 255 }} />
      <ProFormText name="operationId" label={t.operationId()} fieldProps={{ maxLength: 255 }} />
      <ProFormText name="correlationId" label={t.correlationId()} fieldProps={{ maxLength: 255 }} />
      <ProFormText name="businessOperation" label={t.businessOperation()} fieldProps={{ maxLength: 128 }} />
      <ProFormText name="meterId" label={t.meter()} fieldProps={{ maxLength: 255 }} />
      <ProFormDigit name="meterRevision" label={t.revision()} min={1} fieldProps={{ precision: 0 }} />
      <ProFormSelect name="state" label={t.state()} options={(["reserved", "started", "reconciliation_required", "committed", "released"] as const).map((value) => ({ value, label: old.format(value) }))} />
      <ProFormSelect name="timeField" label={t.timeField()} options={[{ value: "createdAt", label: t.createdAt() }, { value: "updatedAt", label: t.updatedAt() }]} allowClear={false} />
      <ProFormText name="from" label={t.from()} fieldProps={{ type: "datetime-local" }} />
      <ProFormText name="until" label={t.until()} fieldProps={{ type: "datetime-local" }} />
    </BillingQueryFilter>
    <ProTable<UsageOperation> rowKey="operationId" headerTitle={<Space>{t.operationsTitle()}<AdminHelpPopover title={t.operationsTitle()}>{t.operationHelp()} {t.timeHelp()}<br />{t.evaluatedAt()} {new Date(page.evaluatedAt).toISOString()}</AdminHelpPopover></Space>} size="small" columns={columns} dataSource={page.items} search={false} pagination={false} options={false} scroll={{ x: "max-content" }} locale={{ emptyText: t.empty() }} />
    <Space wrap>
      {input.page?.cursor && <Link href={operationsHref({ input, cursor: null })}>{t.first()}</Link>}
      {page.nextCursor && <Link href={operationsHref({ input, cursor: page.nextCursor })}>{t.next()}</Link>}
    </Space>
  </>;
}

function operationFilterValues(input: OperationQueryInput) {
  return {
    ...operationScopeValues(input.scope),
    operationId: input.operationId, correlationId: input.correlationId, businessOperation: input.businessOperation, state: input.state,
    meterId: input.meterRef?.id, meterRevision: input.meterRef?.revision, timeField: input.timeField ?? "createdAt",
    from: input.time ? new Date(input.time.from).toISOString().slice(0, 16) : undefined,
    until: input.time ? new Date(input.time.until).toISOString().slice(0, 16) : undefined,
  };
}

function operationScopeValues(scope: BillingQueryScope) {
  if (scope.kind === "platform") {
    return { scope: "platform" };
  }
  if (scope.kind === "workspace") {
    return { scope: scope.includeResources ? "resources" : "workspace", workspaceId: scope.workspaceId };
  }
  return { scope: "target", workspaceId: scope.target.workspaceId, resourceKind: scope.target.resource?.kind, resourceId: scope.target.resource?.id };
}
