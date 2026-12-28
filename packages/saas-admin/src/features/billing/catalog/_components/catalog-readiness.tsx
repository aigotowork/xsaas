/** @aiPurpose Explain configuration readiness without implying provider verification or payment. */
"use client";
import { clientAdminBillingCatalogConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Space, Tag, Typography } from "antd";
import { ProDescriptions } from "@ant-design/pro-components";
import { AdminHelpPopover } from "../../../_components/console/admin-help-popover";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { ProductReadiness } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";

/** @aiPurpose Present exact native readiness and its actionable reason. @aiUsage Catalog collection, product detail and binding pages. */
export function CatalogReadiness({
  readiness,
  compact = false,
}: {
  readiness: ProductReadiness;
  compact?: boolean;
}) {
  const t = useMessages(clientAdminBillingCatalogConsoleMessages);
  if (compact) {
    return (
      <Space size="small">
        <Tag>{t.format(readiness.status)}</Tag>
        {readiness.status !== "ready" && (
          <AdminHelpPopover title={t.readiness()}>{t.format(readiness.code)}</AdminHelpPopover>
        )}
      </Space>
    );
  }
  return (
    <Space direction="vertical" size="middle" className="w-full">
      <Alert
        showIcon
        type={readiness.status === "ready" ? "info" : "warning"}
        message={t.format(readiness.status)}
        description={
          readiness.status === "ready" ? t.readinessHelp() : t.format(readiness.code)
        }
      />
      {readiness.status === "ready" && (
        <ProDescriptions
          title={t.bindingDetails()}
          bordered
          column={{ xs: 1, sm: 2 }}
        >
          <ProDescriptions.Item label={t.provider()}>
            {readiness.binding.provider}
          </ProDescriptions.Item>
          <ProDescriptions.Item label={t.account()} copyable>
            {readiness.binding.accountId}
          </ProDescriptions.Item>
          <ProDescriptions.Item label={t.mode()}>
            {readiness.binding.mode}
          </ProDescriptions.Item>
          <ProDescriptions.Item label={t.stripeProduct()} copyable>
            {readiness.binding.productId}
          </ProDescriptions.Item>
          <ProDescriptions.Item label={t.stripePrice()} copyable>
            {readiness.binding.priceId}
          </ProDescriptions.Item>
          <ProDescriptions.Item label={t.verifiedPrice()}>
            {readiness.binding.verifiedPrice.amountMinor}{" "}
            {readiness.binding.verifiedPrice.currency.toUpperCase()} ·{" "}
            {t.minorUnits()}
            {readiness.binding.verifiedPrice.interval &&
              ` / ${t.format(readiness.binding.verifiedPrice.interval)}`}
          </ProDescriptions.Item>
        </ProDescriptions>
      )}
      <Typography.Paragraph>{t.bindingInstructions()}</Typography.Paragraph>
    </Space>
  );
}
