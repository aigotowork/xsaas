/** @aiPurpose Explain an original fulfillment, its durable grant reference and bounded attempts before recovery. */
"use client";
import { clientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProDescriptions, ProTable, type ProColumns } from "@ant-design/pro-components";
import { Alert, Card, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { AdminHelpPopover } from "../../../_components/console/admin-help-popover";
import type { FulfillmentQueryRecord } from "@xsaas/saas-server/modules/billing/queries/commerce-contracts.ts";
import type { readConsoleAttempts } from "@xsaas/saas-server/modules/administration/billing/console/commerce.ts";
import { canRetryFulfillment } from "@xsaas/saas-server/modules/billing/commerce/fulfillment-summary.ts";
import { commerceDate, commerceHref } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { CommerceStatus, CoverageNotice, CursorNavigation, JsonEvidence, TargetLink } from "./common";
import { CommerceFilters } from "./filters";
import { CommerceRetryForm } from "./retry-form";

type AttemptPage = Awaited<ReturnType<typeof readConsoleAttempts>>;

/** @aiPurpose Recover the same durable identity while keeping schedule, grant and current access distinct. @aiUsage Shared by platform and contextual workspace detail routes. */
export function FulfillmentDetail({ record, attempts, query, pathname, actorId, initialRequestKey }: {
  record: FulfillmentQueryRecord;
  attempts: AttemptPage;
  query: Record<string, string>;
  pathname: string;
  actorId: string;
  initialRequestKey: string;
}) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  const effect = record.effect;
  const rule = effect.effect;
  const definition = rule.kind === "credit_grant" ? rule.wallet : rule.entitlement;
  const returnTo = commerceHref({ pathname, query });
  const columns: ProColumns<AttemptPage["items"][number]>[] = [
    { title: t.attemptId(), dataIndex: "id", copyable: true },
    { title: t.startedAt(), key: "start", render: (_, row) => commerceDate(row.startedAt) },
    { title: t.endedAt(), key: "end", render: (_, row) => commerceDate(row.endedAt) },
    { title: t.actor(), dataIndex: "actorId", copyable: true },
    { title: t.executionState(), key: "status", render: (_, row) => <CommerceStatus value={row.outcome} /> },
    { title: t.reason(), dataIndex: "reason" },
    { title: t.code(), dataIndex: "code" },
  ];
  return <>
    {record.code && <Alert type="warning" showIcon message={t.failureReason()} description={<Typography.Text code>{record.code}</Typography.Text>} />}
    <Card size="small" title={t.fulfillmentFacts()} extra={<AdminHelpPopover title={t.fulfillmentFacts()}>{t.effectsHelp()} {t.grantReferenceHelp()}</AdminHelpPopover>}><ProDescriptions column={{ xs: 1, sm: 2, xl: 3 }}>
      <ProDescriptions.Item label={t.fulfillmentId()}>{record.id}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.executionState()}><CommerceStatus value={record.status} /></ProDescriptions.Item>
      <ProDescriptions.Item label={t.phase()}>{t.phaseValue( { value: record.phase })}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.beneficiary()}><TargetLink target={record.target} /></ProDescriptions.Item>
      <ProDescriptions.Item label={t.source()}>{effect.sourceKind === "purchase" ? <Link href={commerceHref({ pathname: `/admin/billing/purchases/${encodeURIComponent(record.sourceId)}`, query: { returnTo } })}>{record.sourceId}</Link> : t.manual()}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.sourceId()}>{record.sourceId}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.actor()}>{effect.actorId}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.reason()}>{effect.reason}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.dueAt()}>{commerceDate(record.dueAt)}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.nextAttemptAt()}>{commerceDate(record.nextAttemptAt)}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.createdAt()}>{commerceDate(record.createdAt)}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.updatedAt()}>{commerceDate(record.updatedAt)}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.attemptCount()}>{record.attemptCount}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.actualGrant()}>{record.grantId ?? t.noGrant()}</ProDescriptions.Item>
    </ProDescriptions>
    <Link href={commerceHref({ pathname: `/admin/billing/reviews/fulfillment/${encodeURIComponent(record.id)}`, query: { returnTo } })}>{t.review()}</Link></Card>
    <Card size="small" title={t.fixedEffect()}><ProDescriptions column={{ xs: 1, sm: 2, xl: 3 }}>
      <ProDescriptions.Item label={t.packageId()}><Link href={`/admin/billing/catalog/packages/${encodeURIComponent(effect.packageRef.id)}/${effect.packageRef.revision}`}>{effect.packageRef.id}@{effect.packageRef.revision}</Link></ProDescriptions.Item>
      <ProDescriptions.Item label={t.effectId()}>{rule.id}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.effect()}>{t.effectKind( { value: rule.kind })}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.definition()}><Link href={`/admin/billing/catalog/${rule.kind === "credit_grant" ? "wallets" : "entitlements"}/${encodeURIComponent(definition.id)}/${definition.revision}`}>{definition.id}@{definition.revision}</Link></ProDescriptions.Item>
      <ProDescriptions.Item label={t.quantity()}>{effect.quantity}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.ruleAmount()}>{rule.kind === "feature" ? t.enabled() : rule.amount}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.startsAt()}>{commerceDate(effect.startsAt)}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.expiresAt()}>{commerceDate(effect.expiresAt)}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.periodEnd()}>{commerceDate(effect.periodEnd)}</ProDescriptions.Item>
    </ProDescriptions><JsonEvidence value={effect} /></Card>
    {canRetryFulfillment(record) && <Card size="small" title={t.retry()}><CommerceRetryForm workspaceId={record.workspaceId} fulfillmentId={record.id} actorId={actorId} initialRequestKey={initialRequestKey} /></Card>}
    <Card size="small" title={t.attempts()}>
      <CommerceFilters kind="detail" pathname={pathname} query={query} />
      <CoverageNotice page={attempts}>{t.attemptsHelp()}</CoverageNotice>
      <ProTable<AttemptPage["items"][number]> rowKey="id" columns={columns} dataSource={attempts.items} search={false} pagination={false} options={false} scroll={{ x: 900 }} locale={{ emptyText: t.empty() }} />
      <CursorNavigation pathname={pathname} query={query} cursorKey="attemptCursor" nextCursor={attempts.nextCursor} count={attempts.items.length} />
    </Card>
    <JsonEvidence value={record} />
  </>;
}
