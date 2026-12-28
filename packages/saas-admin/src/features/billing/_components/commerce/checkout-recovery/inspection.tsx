/** @aiPurpose Show the exact inspected population and Session identity without inferring payment or grants. */
"use client";
import { clientAdminBillingCommerceConsolecheckoutRecoveryMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProDescriptions, ProTable } from "@ant-design/pro-components";
import { Alert, Tag, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { CheckoutRecoveryInspection, CheckoutSessionObservation } from "@xsaas/saas-server/modules/billing/commerce/recovery/contracts.ts";
import { commerceDate } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";

/** @aiPurpose Show the exact inspected population and Session identity without inferring payment or grants. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CheckoutRecoveryInspectionView({ inspection }: { inspection: CheckoutRecoveryInspection }) {
  const t = useMessages(clientAdminBillingCommerceConsolecheckoutRecoveryMessages);
  return <section aria-label={t.inspectionTitle()} data-checkout-recovery-resolution={inspection.resolution}>
    <ProDescriptions column={{ xs: 1, sm: 2, xl: 3 }}>
      <ProDescriptions.Item label={t.resolutionLabel()}><Tag>{t.format(`resolutions.${inspection.resolution}`)}</Tag></ProDescriptions.Item>
      <ProDescriptions.Item label={t.coverageLabel()}>{t.format(`coverage.${inspection.coverage}`)}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.discoveryLabel()}>{t.format(`discovery.${inspection.discovery}`)}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.observedAt()}>{commerceDate(inspection.observedAt)}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.providerScope()}>{inspection.scope.accountId} · {t.format(`modes.${inspection.scope.mode}`)}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.originalSession()}><Typography.Text copyable={Boolean(inspection.sessionId)}>{inspection.sessionId ?? t.notRecorded()}</Typography.Text></ProDescriptions.Item>
    </ProDescriptions>
    {inspection.resolution === "no_match_in_population" && <Alert type="warning" showIcon message={t.emptyPopulation()} />}
    {inspection.reasons.length > 0 && <Alert type={inspection.resolution === "verified_original" ? "info" : "warning"} showIcon message={inspection.reasons.map((reason) => t.format(`reasons.${reason}`)).join(" · ")} />}
    <ProTable<CheckoutSessionObservation> rowKey="sessionId" search={false} pagination={false} options={false} dataSource={inspection.candidates} scroll={{ x: "max-content" }} columns={[
      { title: t.sessionId(), dataIndex: "sessionId", copyable: true },
      { title: t.sessionState(), render: (_, row) => t.format(`sessionStates.${row.status}`) },
      { title: t.sessionPayment(), render: (_, row) => t.format(`paymentStates.${row.paymentStatus}`) },
      { title: t.identityLabel(), render: (_, row) => t.format(`identity.${row.identity}`) },
      { title: t.expiresAt(), render: (_, row) => commerceDate(row.expiresAt) },
      { title: t.reasonLabel(), render: (_, row) => row.reasons.map((reason) => t.format(`reasons.${reason}`)).join(" · ") },
    ]} />
  </section>;
}
