/** @aiPurpose Show current effective rights and spendable balances with real source provenance. */
"use client";
import { clientAdminBillingAssetsConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProDescriptions, ProTable, type ProColumns } from "@ant-design/pro-components";
import { Alert, Collapse, Space, Tag, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { CurrentAssets } from "@xsaas/saas-server/modules/billing/queries/assets/contracts.ts";
import type { BalanceSummary } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import { RevokeGrantForm } from "./recovery-form";

/** @aiPurpose Prioritize effective entitlements and current balances; explain virtual and durable sources. @aiUsage Exact customer target only, after domain recovery. */
export function CurrentAssetsPanel({ assets, requestKeys }: { assets: CurrentAssets; requestKeys: Record<string, string> }) {
  const t = useMessages(clientAdminBillingAssetsConsoleMessages);
  const persisted = new Map(assets.persistedSources.map((grant) => [grant.grantId, grant]));
  const entitlements = assets.summary.entitlements;
  const balanceColumns: ProColumns<BalanceSummary>[] = [
    { title: t.definition(), render: (_, row) => `${row.definition.id}@${row.definition.revision}` },
    { title: t.unit(), dataIndex: "unit" },
    { title: t.period(), render: (_, row) => row.period ? `${new Date(row.period.start).toISOString()} → ${new Date(row.period.end).toISOString()}` : t.noPeriod() },
    { title: t.available(), dataIndex: "available" }, { title: t.held(), dataIndex: "held" }, { title: t.consumed(), dataIndex: "consumed" },
    { title: t.nextExpiry(), render: (_, row) => row.nextExpiry === null ? t.noExpiry() : new Date(row.nextExpiry).toISOString() },
  ];
  return <>
    <ProDescriptions title={t.currentTitle()} column={1} bordered>
      <ProDescriptions.Item label={t.scope()}>{assets.target.resource ? `${assets.target.resource.kind}:${assets.target.resource.id}` : t.workspace()}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.evaluatedAt()}>{new Date(assets.evaluatedAt).toISOString()}</ProDescriptions.Item>
    </ProDescriptions>
    <Alert type="info" message={t.currentHelp()} description={t.recoveryHelp()} showIcon />
    {assets.target.resource && <Alert type="info" message={t.adapterHelp()} />}
    <ProTable<(typeof entitlements)[number]> rowKey={(row) => `${row.kind}:${row.ref.id}`} headerTitle={t.entitlements()} search={false} pagination={false} options={false} dataSource={entitlements}
      locale={{ emptyText: t.empty() }} scroll={{ x: "max-content" }} columns={[
        { title: t.definition(), render: (_, row) => <Space>{row.definitions.map((ref) => <Link key={`${ref.id}@${ref.revision}`} href={`/admin/billing/catalog/entitlements/${encodeURIComponent(ref.id)}/${ref.revision}`}>{ref.id}@{ref.revision}</Link>)}</Space> },
        { title: t.kind(), render: (_, row) => t.format(row.kind) }, { title: t.amount(), dataIndex: "amount" },
        { title: t.unit(), render: (_, row) => {
          const definition = assets.definitions.find((entry) => entry.id === row.ref.id && entry.revision === row.ref.revision);
          return definition && "unit" in definition ? definition.unit.id : "—";
        } },
        { title: t.sources(), render: (_, row) => row.grantIds.map((id) => <Tag key={id}>{persisted.has(id) ? t.persisted() : t.legacy()}</Tag>) },
      ]} />
    <ProTable<BalanceSummary> rowKey={(row) => JSON.stringify([row.kind, row.definition.id, row.unit, row.period])} headerTitle={t.balances()} columns={balanceColumns} dataSource={assets.balances} search={false} pagination={false} options={false} locale={{ emptyText: t.empty() }} scroll={{ x: "max-content" }} />
    <Typography.Paragraph>{t.balanceHelp()}</Typography.Paragraph>
    <Collapse items={[{ key: "sources", label: t.sources(), children: <ProTable<(typeof assets.summary.grants)[number]> rowKey="id" search={false} pagination={{ pageSize: 25 }} options={false}
      dataSource={assets.summary.grants} locale={{ emptyText: t.empty() }} scroll={{ x: "max-content" }} columns={[
        { title: t.grantId(), dataIndex: "id" }, { title: t.definition(), render: (_, row) => `${row.entitlementRef.id}@${row.entitlementRef.revision}` },
        { title: t.package(), render: (_, row) => <Link href={`/admin/billing/catalog/packages/${encodeURIComponent(row.packageRef.id)}/${row.packageRef.revision}`}>{row.packageRef.id}@{row.packageRef.revision}</Link> },
        { title: t.source(), render: (_, row) => {
          const grant = persisted.get(row.id);
          return grant ? <Space direction="vertical"><Tag>{t.persisted()}</Tag><span>{grant.sourceKind} / {grant.sourceId}</span>{grant.sourceKind === "purchase" || grant.sourceKind === "subscription" ? <Link href={`/admin/billing/purchases/${encodeURIComponent(grant.sourceId)}`}>{t.purchase()}</Link> : null}</Space> : <Space direction="vertical"><Tag>{t.legacy()}</Tag><Link href={`/admin/teams/${encodeURIComponent(assets.target.workspaceId)}`}>{t.legacyContext()}</Link></Space>;
        } },
        { title: t.state(), render: (_, row) => t.format(row.status) }, { title: t.amount(), dataIndex: "amount" },
        { title: t.startsAt(), render: (_, row) => new Date(row.startsAt).toISOString() },
        { title: t.expiresAt(), render: (_, row) => row.expiresAt === null ? t.noExpiry() : new Date(row.expiresAt).toISOString() },
        { title: t.actions(), render: (_, row) => {
          const grant = persisted.get(row.id);
          return grant && grant.revokedAt === null ? <Collapse items={[{ key: "revoke", label: t.revoke(), children: <RevokeGrantForm target={grant.target} grantId={grant.grantId} initialRequestKey={requestKeys[grant.grantId]} /> }]} /> : null;
        } },
      ]} /> }]} />
  </>;
}
