/** @aiPurpose Inspect real environment readiness and retained Stripe mappings without provider writes. */
"use client";
import { clientAdminBillingCatalogConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Card } from "antd";
import { ProDescriptions, ProTable } from "@ant-design/pro-components";
import type { ProColumns } from "@ant-design/pro-components";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { CatalogBindingsView, CatalogProductReadiness } from "@xsaas/saas-server/modules/administration/billing/console/catalog-contracts.ts";
import { catalogDetailHref } from "@xsaas/saas-server/modules/administration/billing/console/catalog-navigation.ts";
import { CatalogReadiness } from "./catalog-readiness";

/** @aiPurpose Separate current readiness from retained account/mode mappings. @aiUsage Live-admin binding projection. */
export function CatalogBindings({
  view,
  returnTo,
}: {
  view: CatalogBindingsView;
  returnTo: string;
}) {
  const t = useMessages(clientAdminBillingCatalogConsoleMessages);
  const bindingsReturn = `/admin/billing/catalog/bindings?${new URLSearchParams({ returnTo })}`;
  const columns: ProColumns<CatalogProductReadiness>[] = [
    {
      title: t.identity(),
      render: (_, product) => (
        <Link
          href={catalogDetailHref({
            identity: {
              collection: "products",
              id: product.id,
              revision: product.revision,
            },
            returnTo: bindingsReturn,
          })}
        >
          {product.id}@{product.revision}
        </Link>
      ),
    },
    {
      title: t.readiness(),
      render: (_, product) => (
        <CatalogReadiness readiness={product.readiness} compact />
      ),
    },
  ];
  return (
    <>
      <Link href={returnTo}>{t.backToResults()}</Link>
      <Alert
        showIcon
        type="info"
        message={t.readinessHelp()}
        description={t.bindingInstructions()}
      />
      <Card title={t.environment()}>
        <ProDescriptions column={{ xs: 1, sm: 2 }} bordered>
          <ProDescriptions.Item label={t.account()}>
            {view.environment.accountId ?? t.accountUnspecified()}
          </ProDescriptions.Item>
          <ProDescriptions.Item label={t.mode()}>
            {view.environment.mode}
          </ProDescriptions.Item>
        </ProDescriptions>
      </Card>
      <ProTable<CatalogProductReadiness>
        headerTitle={t.readiness()}
        dataSource={view.products.readiness}
        columns={columns}
        rowKey={(product) => `${product.id}@${product.revision}`}
        search={false}
        pagination={false}
        options={false}
        expandable={{
          columnTitle: <span className="sr-only">{t.readiness()}</span>,
          expandedRowRender: (product) => (
            <CatalogReadiness readiness={product.readiness} />
          ),
        }}
      />
      <ProTable<CatalogBindingsView["bindings"][number]>
        headerTitle={t.retainedBindings()}
        dataSource={view.bindings}
        rowKey={(row) =>
          `${row.binding.accountId}/${row.binding.mode}/${row.binding.priceId}`
        }
        search={false}
        options={false}
        pagination={false}
        scroll={{ x: 850 }}
        locale={{ emptyText: t.noBindings() }}
        columns={[
          {
            title: t.identity(),
            render: (_, row) => (
              <Link
                href={catalogDetailHref({
                  identity: {
                    collection: "products",
                    ...row.binding.productRef,
                  },
                  returnTo: bindingsReturn,
                })}
              >
                {row.binding.productRef.id}@{row.binding.productRef.revision}
              </Link>
            ),
          },
          { title: t.account(), dataIndex: ["binding", "accountId"] },
          { title: t.mode(), dataIndex: ["binding", "mode"] },
          {
            title: t.stripeProduct(),
            dataIndex: ["binding", "productId"],
            copyable: true,
          },
          {
            title: t.stripePrice(),
            dataIndex: ["binding", "priceId"],
            copyable: true,
          },
          {
            title: t.verifiedPrice(),
            render: (_, row) =>
              `${row.binding.verifiedPrice.amountMinor} ${row.binding.verifiedPrice.currency.toUpperCase()} · ${t.minorUnits()}`,
          },
          {
            title: t.readiness(),
            render: (_, row) => (
              <CatalogReadiness readiness={row.readiness} compact />
            ),
          },
        ]}
      />
    </>
  );
}
