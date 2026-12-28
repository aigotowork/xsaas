/** @aiPurpose Explain fixed purchase terms, independent payment facts and exact coverage-to-effect relationships. */
"use client";
import { clientAdminBillingCommerceConsoleMessages, clientAdminResourcesMessages } from "@xsaas/app/generated/i18n/messages.ts";

import type { ReactNode } from "react";
import { ProDescriptions, ProTable, type ProColumns } from "@ant-design/pro-components";
import { Alert, Card, Space, Tag, Typography } from "antd";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { AdminHelpPopover } from "../../../_components/console/admin-help-popover";
import { buildStripeObjectLink, type StripeObjectKind } from "@xsaas/saas-server/modules/external-resources/index.ts";
import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { PurchaseQueryRecord, PaymentFactQueryRecord, FulfillmentQueryRecord } from "@xsaas/saas-server/modules/billing/queries/commerce-contracts.ts";
import type { BillingQueryPage } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import { commerceDate, commerceHref, commerceMoney } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { CommerceFilters } from "./filters";
import { FulfillmentsTable } from "./fulfillments-table";
import { CommerceStatus, CoverageNotice, CursorNavigation, JsonEvidence, TargetLink } from "./common";

/** @aiPurpose Compare payment processing, review and actual effects without inferring cash received or current access. @aiUsage Authorized exact purchase with independently paged facts/effects. */
export function PurchaseDetail({ record, payments, effects, query, pathname, recovery }: {
  record: PurchaseQueryRecord;
  payments: BillingQueryPage<PaymentFactQueryRecord>;
  effects: BillingQueryPage<FulfillmentQueryRecord>;
  query: Record<string, string>;
  pathname: string;
  recovery?: ReactNode;
}) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  const locale = useLocale();
  const purchase = record.purchase;
  const price = purchase.binding.verifiedPrice;
  const returnTo = commerceHref({ pathname, query });
  const columns: ProColumns<PaymentFactQueryRecord>[] = [
    { title: t.paymentFactId(), dataIndex: "id", copyable: true },
    { title: t.paymentState(), key: "status", render: (_, row) => <CommerceStatus value={row.fact.status} /> },
    { title: t.coverage(), key: "coverage", render: (_, row) => <div><Typography.Text code>{row.fact.coverageKey}</Typography.Text><br />{commerceDate(row.fact.coverageStart)}<br />{commerceDate(row.fact.coverageEnd)}</div> },
    { title: t.occurredAt(), key: "occurred", render: (_, row) => commerceDate(row.fact.occurredAt) },
    { title: t.recordedAt(), key: "recorded", render: (_, row) => commerceDate(row.createdAt) },
    { title: t.processedAt(), key: "processed", render: (_, row) => commerceDate(row.processedAt) },
    { title: t.reversal(), key: "reversal", render: (_, row) => row.fact.reversal ? <div>{t.reversalAmount( { amount: commerceMoney({ amountMinor: row.fact.reversal.amountMinor, currency: price.currency, locale }), total: commerceMoney({ amountMinor: row.fact.reversal.totalMinor, currency: price.currency, locale }) })}<br />{row.fact.reversal.requiresReview && <Tag>{t.reviewRequired()}</Tag>}</div> : "—" },
    { title: t.relatedEffects(), key: "effects", render: (_, row) => <Link href={commerceHref({ pathname, query, changes: { paymentFactId: row.id, fulfillmentCursor: undefined } })}>{t.inspectEffects()}</Link> },
    { title: t.review(), key: "review", render: (_, row) => <Link href={commerceHref({ pathname: `/admin/billing/reviews/payment/${encodeURIComponent(row.id)}`, query: { returnTo } })}>{t.review()}</Link> },
  ];
  return <>
    {record.reviewRequired && <Alert type="warning" showIcon message={t.reviewRequired()} description={t.reviewHelp()} />}
    {record.paymentProcessingPending && <Alert type="warning" showIcon message={t.paymentPending()} />}
    <Card size="small" title={t.purchaseFacts()} extra={<AdminHelpPopover title={t.purchaseFacts()}>{t.purchaseMeaning()}</AdminHelpPopover>}><ProDescriptions column={{ xs: 1, sm: 2, xl: 3 }}>
      <ProDescriptions.Item label={t.purchaseId()}>{purchase.id}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.beneficiary()}><TargetLink target={purchase.target} name={record.workspaceName} /></ProDescriptions.Item>
      <ProDescriptions.Item label={t.actor()}>{record.actorEmail ?? purchase.actorId}<br /><Typography.Text code>{purchase.actorId}</Typography.Text></ProDescriptions.Item>
      <ProDescriptions.Item label={t.paymentState()}><CommerceStatus value={purchase.status} /></ProDescriptions.Item>
      <ProDescriptions.Item label={t.fixedProduct()}><Link href={`/admin/billing/catalog/products/${encodeURIComponent(purchase.productRef.id)}/${purchase.productRef.revision}`}>{purchase.productRef.id}@{purchase.productRef.revision}</Link></ProDescriptions.Item>
      <ProDescriptions.Item label={t.quantity()}>{purchase.quantity}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.fixedPrice()}>{commerceMoney({ amountMinor: price.amountMinor, currency: price.currency, locale })} / {t.interval( { value: price.interval ?? "once" })}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.createdAt()}>{commerceDate(purchase.createdAt)}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.cancelAt()}>{commerceDate(purchase.cancelAt)}</ProDescriptions.Item>
    </ProDescriptions></Card>
    <Card size="small" title={t.binding()}><ProDescriptions column={{ xs: 1, sm: 2, xl: 3 }}>
      <ProDescriptions.Item label={t.accountId()}>{purchase.binding.accountId}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.mode()}>{t.format(purchase.binding.mode === "test" ? "test" : "live")}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.providerProduct()}><StripeObjectLink scope={purchase.binding} kind="product" id={purchase.binding.productId} /></ProDescriptions.Item>
      <ProDescriptions.Item label={t.providerPrice()}><StripeObjectLink scope={purchase.binding} kind="price" id={purchase.binding.priceId} /></ProDescriptions.Item>
      <ProDescriptions.Item label={t.customerId()}><StripeObjectLink scope={purchase.binding} kind="customer" id={purchase.customerId} /></ProDescriptions.Item>
      <ProDescriptions.Item label={t.subscriptionId()}><StripeObjectLink scope={purchase.binding} kind="subscription" id={purchase.subscriptionId} /></ProDescriptions.Item>
      <ProDescriptions.Item label={t.sessionId()}><StripeObjectLink scope={purchase.binding} kind="checkoutSession" id={purchase.checkoutSessionId} /></ProDescriptions.Item>
      <ProDescriptions.Item label={t.subscriptionItemId()}>{purchase.subscriptionItemId ?? "—"}</ProDescriptions.Item>
    </ProDescriptions><JsonEvidence value={purchase.binding} /></Card>
    {recovery}
    <Card size="small" title={t.dateWindow()} extra={<AdminHelpPopover title={t.dateWindow()}>{t.detailTimeHelp()}</AdminHelpPopover>}><CommerceFilters kind="detail" pathname={pathname} query={query} /></Card>
    <Card size="small" title={t.paymentFacts()}>
      <CoverageNotice page={payments}>{t.paymentFactsHelp()}</CoverageNotice>
      <ProTable<PaymentFactQueryRecord> rowKey="id" columns={columns} dataSource={payments.items} search={false} pagination={false} options={false} scroll={{ x: 1200 }} locale={{ emptyText: t.empty() }} expandable={{ columnTitle: <span className="sr-only">{t.json()}</span>, expandedRowRender: (row) => <JsonEvidence value={row} /> }} />
      <CursorNavigation pathname={pathname} query={query} cursorKey="paymentCursor" nextCursor={payments.nextCursor} count={payments.items.length} label={t.paymentFacts()} />
    </Card>
    <Card size="small" title={t.relatedEffects()}>
      <Space wrap>{query.paymentFactId && <Typography.Text code>{query.paymentFactId}</Typography.Text>}<Link href={commerceHref({ pathname, query, changes: { paymentFactId: undefined, fulfillmentCursor: undefined } })}>{t.allEffects()}</Link></Space>
      <CoverageNotice page={effects}>{t.effectsHelp()}</CoverageNotice>
      <FulfillmentsTable items={effects.items} returnTo={returnTo} />
      <CursorNavigation pathname={pathname} query={query} cursorKey="fulfillmentCursor" nextCursor={effects.nextCursor} count={effects.items.length} label={t.relatedEffects()} />
    </Card>
    <JsonEvidence value={record} />
  </>;
}

function StripeObjectLink({ scope, kind, id }: { scope: ProviderScope; kind: StripeObjectKind; id: string | null }) {
  const t = useMessages(clientAdminResourcesMessages);
  const action = id ? buildStripeObjectLink({ scope, kind, id }) : null;
  if (!action) {
    return <>{id ?? "—"}</>;
  }
  return <Typography.Link href={action.href} target="_blank" rel="noopener noreferrer" aria-label={`${id} · ${t.format(`objects.${kind}`)}`}>{id}</Typography.Link>;
}
