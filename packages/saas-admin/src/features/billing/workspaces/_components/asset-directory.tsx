/** @aiPurpose Search customer identity and workspace kind using real server cursor results. */
"use client";
import { clientAdminBillingAssetsConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProForm, ProFormSelect, ProFormText, ProTable, type ProColumns } from "@ant-design/pro-components";
import { Space, Tag } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link, useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { AssetWorkspace, AssetWorkspaceQueryInput } from "@xsaas/saas-server/modules/billing/queries/assets/contracts.ts";
import type { BillingQueryPage } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";

/** @aiPurpose Locate a customer by email, name, slug or ID. @aiUsage Customer directory RSC supplies initial server page. */
export function AssetDirectory({ input, page }: { input: AssetWorkspaceQueryInput; page: BillingQueryPage<AssetWorkspace> }) {
  const t = useMessages(clientAdminBillingAssetsConsoleMessages);
  const router = useRouter();
  const columns: ProColumns<AssetWorkspace>[] = [
    { title: t.name(), dataIndex: "name" }, { title: t.slug(), dataIndex: "slug" },
    { title: t.kind(), render: (_, row) => <Tag>{t.format(row.kind)}</Tag> },
    { title: t.workspaceId(), dataIndex: "id" },
    { title: t.actions(), render: (_, row) => <Link href={`/admin/billing/workspaces/${encodeURIComponent(row.id)}`}>{t.open()}</Link> },
  ];
  function href(cursor?: string) {
    const query = new URLSearchParams({ search: input.search ?? "", kind: input.kind ?? "all", ...(cursor ? { cursor } : {}) });
    return `/admin/billing/workspaces?${query}`;
  }
  return <>
    <ProForm<{ search?: string; kind?: string }> key={href()} initialValues={{ search: input.search, kind: input.kind ?? "all" }} layout="inline"
      submitter={{ searchConfig: { submitText: t.search(), resetText: t.reset() } }}
      onFinish={async (values) => {
        router.push(`/admin/billing/workspaces?${new URLSearchParams({ search: values.search ?? "", kind: values.kind ?? "all" })}`);
        return true;
      }}>
      <ProFormText name="search" label={t.search()} fieldProps={{ maxLength: 255 }} />
      <ProFormSelect name="kind" label={t.kind()} allowClear={false} options={(["all", "personal", "shared"] as const).map((value) => ({ value, label: t.format(value) }))} />
    </ProForm>
    <ProTable<AssetWorkspace> rowKey="id" headerTitle={t.assetsTitle()} columns={columns} dataSource={page.items} search={false} pagination={false} options={false} scroll={{ x: "max-content" }} locale={{ emptyText: t.empty() }} />
    <Space>{input.page?.cursor && <Link href={href()}>{t.first()}</Link>}{page.nextCursor && <Link href={href(page.nextCursor)}>{t.next()}</Link>}</Space>
  </>;
}
