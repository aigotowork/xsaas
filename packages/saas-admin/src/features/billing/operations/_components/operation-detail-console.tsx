/** @aiPurpose Explain fixed consumption pricing, allocation provenance and independently paged process facts. */
"use client";
import { clientAdminBillingAssetsConsoleMessages, clientAdminBillingMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProDescriptions, ProTable, type ProColumns } from "@ant-design/pro-components";
import { Alert, Collapse, Space, Tag, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { readConsoleOperation } from "@xsaas/saas-server/modules/administration/billing/console/assets.ts";
import type { OperationAllocation } from "@xsaas/saas-server/modules/billing/queries/allocations/contracts.ts";
import type { BalanceCharge, BillingEvent, LedgerEntry } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";

interface DetailProps {
  detail: NonNullable<Awaited<ReturnType<typeof readConsoleOperation>>>;
  returnTo: string;
  cursors: { allocationsCursor?: string; eventsCursor?: string; ledgerCursor?: string };
}

/** @aiPurpose Keep usage, upper bound, reserved debits and settled debits distinct. @aiUsage Both platform and workspace detail routes supply real domain facts. */
export function OperationDetailConsole({ detail, returnTo, cursors }: DetailProps) {
  const t = useMessages(clientAdminBillingAssetsConsoleMessages);
  const old = useMessages(clientAdminBillingMessages);
  const { operation, meter } = detail;
  const root = `/admin/billing/operations/${encodeURIComponent(operation.operationId)}`;
  function pageHref({ key, cursor }: { key: keyof DetailProps["cursors"]; cursor: string }): string {
    const query = new URLSearchParams({ back: returnTo });
    for (const [name, value] of Object.entries({ ...cursors, [key]: cursor })) {
      if (value) {
        query.set(name, value);
      }
    }
    return `${root}?${query}`;
  }
  const allocationColumns: ProColumns<OperationAllocation>[] = [
    { title: t.bucket(), dataIndex: "bucketId" },
    { title: t.definition(), render: (_, row) => `${row.bucket.definition.id}@${row.bucket.definition.revision}` },
    { title: t.unit(), render: (_, row) => row.bucket.unit },
    { title: t.reservedDebit(), dataIndex: "amount" },
    { title: t.actualDebit(), dataIndex: "consumed" },
    { title: t.grantId(), render: (_, row) => <Link href={`/admin/billing/workspaces/${encodeURIComponent(row.grant.target.workspaceId)}?${new URLSearchParams({ view: "grants", ...(row.grant.target.resource ? { resourceKind: row.grant.target.resource.kind, resourceId: row.grant.target.resource.id } : {}) })}`}>{row.grant.grantId}</Link> },
    { title: t.source(), render: (_, row) => <Space direction="vertical"><span>{row.grant.sourceKind} / {row.grant.sourceId}</span>{row.grant.sourceKind === "purchase" || row.grant.sourceKind === "subscription" ? <Link href={`/admin/billing/purchases/${encodeURIComponent(row.grant.sourceId)}`}>{t.purchase()}</Link> : null}<Typography.Text code>{row.grant.sourceKey}</Typography.Text></Space> },
  ];
  const eventColumns: ProColumns<BillingEvent>[] = [
    { title: t.sequence(), dataIndex: "sequence" }, { title: t.eventType(), dataIndex: "type" },
    { title: t.actor(), render: (_, row) => `${row.actor.kind} / ${row.actor.id}` }, { title: t.reason(), dataIndex: "reason" },
    { title: t.occurredAt(), render: (_, row) => new Date(row.occurredAt).toISOString() },
    { title: t.recordedAt(), render: (_, row) => new Date(row.createdAt).toISOString() },
  ];
  const ledgerColumns: ProColumns<LedgerEntry>[] = [
    { title: t.bucket(), dataIndex: "bucketId" }, { title: t.availableDelta(), dataIndex: "availableDelta" },
    { title: t.heldDelta(), dataIndex: "heldDelta" }, { title: t.consumedDelta(), dataIndex: "consumedDelta" },
    { title: t.expiredDelta(), dataIndex: "expiredDelta" }, { title: t.reversedDelta(), dataIndex: "reversedDelta" },
    { title: t.recordedAt(), render: (_, row) => new Date(row.createdAt).toISOString() },
  ];
  return <>
    <Link href={returnTo}>{t.back()}</Link>
    <ProDescriptions title={operation.operationId} column={{ xs: 1, md: 2, xl: 3 }} bordered>
      <ProDescriptions.Item label={t.workspaceId()}><Link href={`/admin/billing/workspaces/${encodeURIComponent(operation.target.workspaceId)}`}>{operation.target.workspaceId}</Link></ProDescriptions.Item>
      <ProDescriptions.Item label={t.scope()}>{operation.target.resource ? `${operation.target.resource.kind}:${operation.target.resource.id}` : t.workspace()}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.state()}><Tag>{old.format(operation.state)}</Tag></ProDescriptions.Item>
      <ProDescriptions.Item label={t.businessOperation()}>{operation.businessOperation}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.correlationId()}>{operation.correlationId}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.meter()}><Link href={`/admin/billing/catalog/meters/${encodeURIComponent(meter.id)}/${meter.revision}`}>{meter.id}@{meter.revision}</Link></ProDescriptions.Item>
      <ProDescriptions.Item label={t.upperBound()}>{operation.upperBound} {meter.usageUnit.id}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.actualUsage()}>{operation.actualUsage === null ? t.unknown() : `${operation.actualUsage} ${meter.usageUnit.id}`}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.evidence()}>{operation.evidence ?? t.unknown()}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.createdAt()}>{new Date(operation.createdAt).toISOString()}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.updatedAt()}>{new Date(operation.updatedAt).toISOString()}</ProDescriptions.Item>
    </ProDescriptions>
    <Alert type="info" showIcon message={t.operationHelp()} description={t.adapterHelp()} />
    <ProTable<DebitRow> rowKey="key" headerTitle={t.pricing()} search={false} pagination={false} options={false} scroll={{ x: "max-content" }} locale={{ emptyText: t.noDebits() }}
      dataSource={meter.debits.map((debit, index) => {
        const ref = debit.kind === "credit" ? debit.wallet : debit.entitlement;
        const reserved = operation.charges.find((charge) => matchesDebit({ charge, kind: debit.kind, id: ref.id }));
        const settled = operation.settledCharges.find((charge) => matchesDebit({ charge, kind: debit.kind, id: ref.id }));
        return { key: String(index), definition: `${ref.id}@${ref.revision}`, unit: reserved?.unit ?? settled?.unit ?? t.unknown(),
          strategy: debit.strategy.kind === "flat" ? t.flatFormula( { amount: debit.strategy.amount }) : debit.strategy.kind === "per_unit" ? t.perUnitFormula( { amount: debit.strategy.amount }) : t.blockFormula( { amount: debit.strategy.amount, size: debit.strategy.size }),
          reserved: reserved?.amount ?? t.unknown(), settled: settled?.amount ?? t.unknown() };
      })}
      columns={[{ title: t.definition(), dataIndex: "definition" }, { title: t.pricing(), dataIndex: "strategy" },
        { title: t.unit(), dataIndex: "unit" }, { title: t.reservedDebit(), dataIndex: "reserved" }, { title: t.actualDebit(), dataIndex: "settled" }]} />
    <Typography.Paragraph>{t.simultaneousHelp()}</Typography.Paragraph>
    {meter.requiredFeatures.length > 0 && <Space wrap>{t.requiredFeatures()}{meter.requiredFeatures.map((ref) => <Link key={`${ref.id}@${ref.revision}`} href={`/admin/billing/catalog/entitlements/${encodeURIComponent(ref.id)}/${ref.revision}`}>{ref.id}@{ref.revision}</Link>)}</Space>}
    <ProTable<OperationAllocation> rowKey="allocationId" headerTitle={t.allocations()} columns={allocationColumns} dataSource={detail.allocations.items} search={false} pagination={false} options={false} scroll={{ x: "max-content" }} locale={{ emptyText: t.empty() }} />
    <Typography.Paragraph>{t.allocationHelp()}</Typography.Paragraph>
    {detail.allocations.nextCursor && <Link href={pageHref({ key: "allocationsCursor", cursor: detail.allocations.nextCursor })}>{t.nextAllocations()}</Link>}
    <ProTable<BillingEvent> rowKey="eventId" headerTitle={t.events()} columns={eventColumns} dataSource={detail.events.items} search={false} pagination={false} options={false} scroll={{ x: "max-content" }} locale={{ emptyText: t.empty() }} />
    {detail.events.nextCursor && <Link href={pageHref({ key: "eventsCursor", cursor: detail.events.nextCursor })}>{t.nextEvents()}</Link>}
    <ProTable<LedgerEntry> rowKey="entryId" headerTitle={t.ledger()} columns={ledgerColumns} dataSource={detail.ledger.items} search={false} pagination={false} options={false} scroll={{ x: "max-content" }} locale={{ emptyText: t.empty() }} />
    {detail.ledger.nextCursor && <Link href={pageHref({ key: "ledgerCursor", cursor: detail.ledger.nextCursor })}>{t.nextLedger()}</Link>}
    <Collapse items={[{ key: "raw", label: t.rawEvidence(), children: <pre className="max-h-96 overflow-auto" tabIndex={0}>{JSON.stringify(detail, null, 2)}</pre> }]} />
  </>;
}

function matchesDebit({ charge, kind, id }: { charge: BalanceCharge; kind: BalanceCharge["kind"]; id: string }): boolean {
  return charge.kind === kind && charge.definition.id === id;
}

interface DebitRow { key: string; definition: string; unit: string; strategy: string; reserved: number | string; settled: number | string }
