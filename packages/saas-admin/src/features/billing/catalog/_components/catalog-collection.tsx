/** @aiPurpose Find published billing subjects with full-catalog search and recoverable version links. */
"use client";
import { clientAdminBillingCatalogConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useEffect, useRef } from "react";
import { Space, Tag } from "antd";
import { ProFormDigit, ProFormSelect, ProFormText, ProTable } from "@ant-design/pro-components";
import type { ProColumns } from "@ant-design/pro-components";
import { AdminHelpPopover } from "../../../_components/console/admin-help-popover";
import "../../_components/billing-console.css";
import { BillingQueryFilter } from "../../_components/query-filter";
import { renderBillingFilterCollapse } from "../../_components/filter-collapse";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link, useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { CATALOG_COLLECTIONS } from "@xsaas/saas-server/modules/billing/catalog-content/contracts.ts";
import type { CatalogEntry } from "@xsaas/saas-server/modules/billing/catalog-content/contracts.ts";
import type { CatalogCollectionView } from "@xsaas/saas-server/modules/administration/billing/console/catalog-contracts.ts";
import { catalogCollectionHref, catalogDetailHref } from "@xsaas/saas-server/modules/administration/billing/console/catalog-navigation.ts";
import { catalogConsoleQuerySchema, type CatalogConsoleQuery } from "@xsaas/saas-server/modules/billing/schemas/catalog-console.schema.ts";
import { CatalogReadiness } from "./catalog-readiness";

/** @aiPurpose Search all static definitions and navigate exact versions. @aiUsage Supply the live-admin collection projection from the server route. */
export function CatalogCollection({ view }: { view: CatalogCollectionView }) {
  const t = useMessages(clientAdminBillingCatalogConsoleMessages);
  const router = useRouter();
  const selectedLink = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (view.query.selected) {
      selectedLink.current?.focus({ preventScroll: true });
    }
  }, [view.query.selected]);
  const columns: ProColumns<CatalogEntry>[] = [
    {
      title: t.name(),
      dataIndex: "name",
      render: (_, entry) => {
        const key = `${entry.collection}/${entry.id}@${entry.revision}`;
        return (
          <Link
            ref={view.query.selected === key ? selectedLink : undefined}
            href={catalogDetailHref({
              identity: entry,
              returnTo: catalogCollectionHref({ ...view.query, selected: key }),
            })}
          >
            {entry.name}
          </Link>
        );
      },
    },
    {
      title: t.identity(),
      dataIndex: "id",
      copyable: true,
      renderText: (_, entry) => `${entry.id}@${entry.revision}`,
    },
    {
      title: t.summary(),
      render: (_, entry) => entry.content?.summary ?? t.missingContent(),
    },
    {
      title: t.sales(),
      hideInTable: view.query.collection !== "products",
      render: (_, entry) => (
        <Tag>{t.format(entry.saleIds.length > 0 ? "offered" : "not_offered")}</Tag>
      ),
    },
    {
      title: t.readiness(),
      hideInTable: view.query.collection !== "products",
      render: (_, entry) => {
        const readiness = view.readiness.find(
          (item) => item.id === entry.id && item.revision === entry.revision,
        )?.readiness;
        return readiness ? (
          <CatalogReadiness readiness={readiness} compact />
        ) : (
          t.unavailable()
        );
      },
    },
  ];
  return (
    <>
      <Space wrap>
        <Link href="/admin/billing/catalog/editor">{t.draftEditor()}</Link>
        <Link
          href={`/admin/billing/catalog/bindings?${new URLSearchParams({ returnTo: catalogCollectionHref(view.query) })}`}
        >
          {t.bindings()}
        </Link>
      </Space>
      <AdminHelpPopover title={t.searchAction()}>{t.searchScope()}</AdminHelpPopover>
      <BillingQueryFilter<CatalogConsoleQuery>
        key={catalogCollectionHref(view.query)}
        initialValues={view.query}
        className="billing-filters"
        layout="vertical"
        defaultCollapsed
        collapseRender={renderBillingFilterCollapse}
        submitter={{
          searchConfig: {
            submitText: t.searchAction(),
            resetText: t.reset(),
          },
        }}
        onReset={() =>
          router.push(
            catalogCollectionHref(
              catalogConsoleQuerySchema.parse({
                collection: view.query.collection,
              }),
            ),
          )
        }
        onFinish={async (values) => {
          router.push(
            catalogCollectionHref(
              catalogConsoleQuerySchema.parse({
                ...values,
                revision: values.revision ?? undefined,
                selected: undefined,
                page: 1,
                pageSize: view.query.pageSize,
              }),
            ),
          );
        }}
      >
        <ProFormSelect
          name="collection"
          label={t.collection()}
          allowClear={false}
          options={CATALOG_COLLECTIONS.map((value) => ({
            value,
            label: t.format(value),
          }))}
        />
        <ProFormText
          name="search"
          label={t.search()}
          fieldProps={{ maxLength: 300 }}
        />
        <ProFormDigit
          name="revision"
          label={t.revision()}
          min={1}
          fieldProps={{ precision: 0 }}
        />
        <ProFormSelect
          name="sales"
          label={t.sales()}
          allowClear={false}
          options={(["all", "offered", "not_offered"] as const).map(
            (value) => ({ value, label: t.format(value) }),
          )}
        />
      </BillingQueryFilter>
      <ProTable<CatalogEntry>
        headerTitle={t.format(view.query.collection)}
        rowKey={(entry) => `${entry.collection}/${entry.id}@${entry.revision}`}
        search={false}
        dataSource={view.entries}
        columns={columns}
        options={false}
        scroll={{ x: 780 }}
        locale={{ emptyText: t.noResults() }}
        pagination={{
          current: view.query.page,
          pageSize: view.query.pageSize,
          total: view.total,
          showSizeChanger: true,
          pageSizeOptions: [10, 25, 50, 100],
          onChange: (page, pageSize) =>
            router.push(
              catalogCollectionHref({
                ...view.query,
                page,
                pageSize,
                selected: undefined,
              }),
            ),
        }}
      />
    </>
  );
}
