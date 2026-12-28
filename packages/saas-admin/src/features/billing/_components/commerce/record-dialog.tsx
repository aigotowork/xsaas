/** @aiPurpose Inspect a commerce record in place through readable facts and explicit investigation links. */
"use client";

import { useState } from "react";
import { Button, Descriptions, Modal, Space, Tag, Typography } from "antd";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { clientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { FulfillmentQueryRecord, PurchaseQueryRecord, SubscriptionQueryRecord } from "@xsaas/saas-server/modules/billing/queries/commerce-contracts.ts";
import { commerceDate, commerceHref, commerceMoney } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { CommerceStatus, JsonEvidence, TargetLink } from "./common";

/** @aiPurpose Show a record summary without losing the collection filters or position. @aiUsage Pass the existing authorized row; deeper actions remain on its investigation route. */
export function CommerceRecordDialog(props: CommerceRecordDialogProps) {
  const [open, setOpen] = useState(false);
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  const id = props.kind === "purchase" ? props.record.purchase.id : props.kind === "subscription" ? props.record.subscriptionId : props.record.id;
  const purchaseId = props.kind === "purchase" ? props.record.purchase.id : props.kind === "subscription" ? props.record.purchaseId : null;
  const pathname = props.kind === "fulfillment" ? `/admin/billing/fulfillments/${encodeURIComponent(props.record.id)}` : purchaseId ? `/admin/billing/purchases/${encodeURIComponent(purchaseId)}` : null;
  return <>
    <Button type="link" className="billing-record-id" title={id} onClick={() => setOpen(true)} aria-haspopup="dialog">{id}</Button>
    <Modal className="billing-dialog" title={t.recordDetails()} open={open} onCancel={() => setOpen(false)} destroyOnHidden closable={{ "aria-label": t.close() }}
      footer={pathname ? <Link href={commerceHref({ pathname, query: { returnTo: props.returnTo } })} onClick={() => setOpen(false)}>{t.openInvestigation()}</Link> : null}>
      <div className="billing-workspace">
        <Typography.Text copyable>{id}</Typography.Text>
        {props.kind === "purchase" && <PurchaseRecordFacts record={props.record} />}
        {props.kind === "subscription" && <SubscriptionRecordFacts record={props.record} />}
        {props.kind === "fulfillment" && <FulfillmentRecordFacts record={props.record} />}
        <JsonEvidence value={props.record} />
      </div>
    </Modal>
  </>;
}

function PurchaseRecordFacts({ record }: { record: PurchaseQueryRecord }) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  const locale = useLocale();
  const { purchase } = record;
  const price = purchase.binding.verifiedPrice;
  return <Descriptions className="billing-record-facts" size="small" column={1} bordered>
    <Descriptions.Item label={t.paymentState()}><CommerceStatus value={purchase.status} /></Descriptions.Item>
    <Descriptions.Item label={t.beneficiary()}><TargetLink target={purchase.target} name={record.workspaceName} /></Descriptions.Item>
    <Descriptions.Item label={t.actor()}>{record.actorEmail ?? purchase.actorId}</Descriptions.Item>
    <Descriptions.Item label={t.fixedProduct()}>{purchase.productRef.id}@{purchase.productRef.revision}</Descriptions.Item>
    <Descriptions.Item label={t.fixedPrice()}>{commerceMoney({ amountMinor: price.amountMinor, currency: price.currency, locale })} / {t.interval({ value: price.interval ?? "once" })}</Descriptions.Item>
    <Descriptions.Item label={t.quantity()}>{purchase.quantity}</Descriptions.Item>
    <Descriptions.Item label={t.fulfillmentCounts()}><Space wrap>{Object.entries(record.fulfillments).filter(([, count]) => count > 0).map(([value, count]) => <Tag key={value}>{t.state({ value })}: {count}</Tag>)}</Space></Descriptions.Item>
    {record.reviewRequired && <Descriptions.Item label={t.review()}><Tag color="warning">{t.reviewRequired()}</Tag></Descriptions.Item>}
    {record.paymentProcessingPending && <Descriptions.Item label={t.paymentState()}><Tag color="warning">{t.paymentPending()}</Tag></Descriptions.Item>}
    <Descriptions.Item label={t.providerScope()}>{purchase.binding.accountId} · {t.format(purchase.binding.mode)}</Descriptions.Item>
    <Descriptions.Item label={t.subscriptionId()}>{purchase.subscriptionId ?? "—"}</Descriptions.Item>
    <Descriptions.Item label={t.customerId()}>{purchase.customerId ?? "—"}</Descriptions.Item>
    <Descriptions.Item label={t.createdAt()}>{commerceDate(purchase.createdAt)}</Descriptions.Item>
  </Descriptions>;
}

function SubscriptionRecordFacts({ record }: { record: SubscriptionQueryRecord }) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  return <Descriptions className="billing-record-facts" size="small" column={1} bordered>
    <Descriptions.Item label={t.source()}><Tag>{t.format(record.source === "native_purchase" ? "native" : "legacy")}</Tag></Descriptions.Item>
    <Descriptions.Item label={t.status()}><CommerceStatus value={record.status} /></Descriptions.Item>
    <Descriptions.Item label={t.beneficiary()}><TargetLink target={record.target} /></Descriptions.Item>
    <Descriptions.Item label={t.purchaseRelation()}>{record.purchaseId ?? t.relationUnknown()}</Descriptions.Item>
    <Descriptions.Item label={t.fixedProduct()}>{record.productRef ? `${record.productRef.id}@${record.productRef.revision}` : t.unknown()}</Descriptions.Item>
    <Descriptions.Item label={t.providerScope()}>{record.providerScope ? `${record.providerScope.accountId} · ${t.format(record.providerScope.mode)}` : t.scopeUnknown()}</Descriptions.Item>
    <Descriptions.Item label={t.customerId()}>{record.customerId ?? "—"}</Descriptions.Item>
    <Descriptions.Item label={t.subscriptionItemId()}>{record.subscriptionItemId ?? "—"}</Descriptions.Item>
    <Descriptions.Item label={t.accessExpiresAt()}>{commerceDate(record.accessExpiresAt)}</Descriptions.Item>
    <Descriptions.Item label={t.cancelAtPeriodEnd()}>{record.cancelAtPeriodEnd === null ? t.unknown() : t.format(record.cancelAtPeriodEnd ? "yes" : "no")}</Descriptions.Item>
    <Descriptions.Item label={t.cancelAt()}>{commerceDate(record.cancelAt)}</Descriptions.Item>
    <Descriptions.Item label={t.createdAt()}>{commerceDate(record.createdAt)}</Descriptions.Item>
  </Descriptions>;
}

function FulfillmentRecordFacts({ record }: { record: FulfillmentQueryRecord }) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  return <Descriptions className="billing-record-facts" size="small" column={1} bordered>
    <Descriptions.Item label={t.executionState()}><CommerceStatus value={record.status} /></Descriptions.Item>
    <Descriptions.Item label={t.phase()}>{t.phaseValue({ value: record.phase })}</Descriptions.Item>
    <Descriptions.Item label={t.beneficiary()}><TargetLink target={record.target} /></Descriptions.Item>
    <Descriptions.Item label={t.sourceId()}>{record.sourceId}</Descriptions.Item>
    <Descriptions.Item label={t.packageId()}>{record.effect.packageRef.id}@{record.effect.packageRef.revision}</Descriptions.Item>
    <Descriptions.Item label={t.effect()}>{record.effect.effect.id} · {t.effectKind({ value: record.effect.effect.kind })}</Descriptions.Item>
    <Descriptions.Item label={t.dueAt()}>{commerceDate(record.dueAt)}</Descriptions.Item>
    <Descriptions.Item label={t.nextAttemptAt()}>{commerceDate(record.nextAttemptAt)}</Descriptions.Item>
    <Descriptions.Item label={t.attemptCount()}>{record.attemptCount}</Descriptions.Item>
    <Descriptions.Item label={t.code()}>{record.code ?? "—"}</Descriptions.Item>
    <Descriptions.Item label={t.actualGrant()}>{record.grantId ?? t.noGrant()}</Descriptions.Item>
  </Descriptions>;
}

type CommerceRecordDialogProps = { returnTo: string } & (
  | { kind: "purchase"; record: PurchaseQueryRecord }
  | { kind: "subscription"; record: SubscriptionQueryRecord }
  | { kind: "fulfillment"; record: FulfillmentQueryRecord }
);
