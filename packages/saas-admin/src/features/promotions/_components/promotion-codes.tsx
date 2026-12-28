/** @aiPurpose Operate persistent redemption batches and inspect recoverable individual codes. */
"use client";
import { clientPromotionAdminMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState } from "react";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { ProTable, type ProColumns } from "@ant-design/pro-components";
import { App, Button, Drawer, Input, Popconfirm, Space, Tag } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { PromotionCode, PromotionCodeBatch } from "@xsaas/saas-server/modules/promotion/codes/contracts.ts";
import type { PromotionPage } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { listPromotionCodeBatchesAction, listPromotionCodesAction, getPromotionCodeBatchAction, getPromotionCodeAction, disablePromotionCodeBatchAction, disablePromotionCodeAction } from "@xsaas/app/generated/browser/admin-promotions.ts";
import { CodeBatchForm } from "./code-batch-form";

/** @aiPurpose Find batches, recover generated plaintext codes, and disable future redemptions. @aiUsage Disabling preserves historical claims; list continuations retain their original filters. */
export function PromotionCodes({ staffUserId }: { staffUserId: string }) {
  const t = useMessages(clientPromotionAdminMessages);
  const { message } = App.useApp();
  const [campaignId, setCampaignId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [codeId, setCodeId] = useState("");
  const [batches, setBatches] = useState<PromotionPage<PromotionCodeBatch> | null>(null);
  const [batchScope, setBatchScope] = useState<string | undefined>();
  const [creating, setCreating] = useState(false);
  function failed({ error }: { error: { serverError?: { message: string } } }) {
    void message.error(error.serverError?.message ?? t.failure());
  }
  const listBatches = useAction(listPromotionCodeBatchesAction, { onSuccess: ({ data, input }) => {
    if (data) {
      setBatches((current) => input.page?.cursor && current ? { items: [...current.items, ...data.items], nextCursor: data.nextCursor } : data);
      setBatchScope(input.campaignId);
    }
  }, onError: failed });
  const { codes, setCodes, codeScope, listCodes, getCode, disableCode } = useCodeRecords({ failed });
  const getBatch = useAction(getPromotionCodeBatchAction, { onSuccess: ({ data }) => {
    if (data) {
      setBatches({ items: [data], nextCursor: null });
      listCodes.execute({ batchId: data.batchId, page: { limit: 25 } });
    } else {
      void message.error(t.notFound());
    }
  }, onError: failed });
  const disableBatch = useAction(disablePromotionCodeBatchAction, { onSuccess: ({ data }) => {
    if (data?.ok) {
      setBatches((current) => current && ({ ...current, items: current.items.map((batch) => batch.batchId === data.value.batchId ? data.value : batch) }));
      void message.success(t.saved());
    } else {
      void message.error(t.refused( { code: data?.error.code ?? "unknown" }));
    }
  }, onError: failed });
  return <>
    <Space wrap>
      <Button type="primary" onClick={() => setCreating(true)}>{t.newBatch()}</Button>
      <Input aria-label={t.campaignId()} placeholder={t.campaignId()} value={campaignId} maxLength={128} onChange={(event) => setCampaignId(event.target.value)} />
      <Button loading={listBatches.isExecuting} onClick={() => listBatches.execute({ campaignId: campaignId || undefined, page: { limit: 25 } })}>{t.searchBatches()}</Button>
      <Input aria-label={t.batchId()} placeholder={t.batchId()} value={batchId} maxLength={128} onChange={(event) => setBatchId(event.target.value)} />
      <Button disabled={!batchId} loading={getBatch.isExecuting} onClick={() => getBatch.execute({ batchId })}>{t.getBatch()}</Button>
    </Space>
    <CodeBatchTable page={batches} loading={listBatches.isExecuting} disabling={disableBatch.isExecuting} onDisable={disableBatch.execute}
      onViewCodes={(batch) => { setBatchId(batch.batchId); listCodes.execute({ batchId: batch.batchId, page: { limit: 25 } }); }}
      onMore={() => listBatches.execute({ campaignId: batchScope, page: { cursor: batches?.nextCursor ?? undefined, limit: 25 } })} />
    <Space wrap>
      <Input aria-label={t.codeId()} placeholder={t.codeId()} value={codeId} maxLength={128} onChange={(event) => setCodeId(event.target.value)} />
      <Button disabled={!codeId} loading={getCode.isExecuting} onClick={() => getCode.execute({ codeId })}>{t.getCode()}</Button>
      <Button loading={listCodes.isExecuting} onClick={() => listCodes.execute({ campaignId: campaignId || undefined, batchId: batchId || undefined, page: { limit: 25 } })}>{t.searchCodes()}</Button>
    </Space>
    <CodeTable page={codes} loading={listCodes.isExecuting} disabling={disableCode.isExecuting} onDisable={disableCode.execute}
      onMore={() => listCodes.execute({ ...codeScope, page: { cursor: codes?.nextCursor ?? undefined, limit: 25 } })} />
    <Drawer title={t.newBatch()} open={creating} size="large" onClose={() => setCreating(false)} destroyOnHidden>
      {creating && <CodeBatchForm staffUserId={staffUserId} initialCampaignId={campaignId} onCreated={(receipt) => {
        setBatches({ items: [receipt.batch], nextCursor: null });
        setCodes({ items: receipt.codes, nextCursor: null });
        setBatchId(receipt.batch.batchId);
      }} />}
    </Drawer>
  </>;
}

function useCodeRecords({ failed }: { failed: (result: { error: { serverError?: { message: string } } }) => void }) {
  const t = useMessages(clientPromotionAdminMessages);
  const { message } = App.useApp();
  const [codes, setCodes] = useState<PromotionPage<PromotionCode> | null>(null);
  const [codeScope, setCodeScope] = useState<{ campaignId?: string; batchId?: string }>({});
  const listCodes = useAction(listPromotionCodesAction, { onSuccess: ({ data, input }) => {
    if (data) {
      setCodes((current) => input.page?.cursor && current ? { items: [...current.items, ...data.items], nextCursor: data.nextCursor } : data);
      setCodeScope({ campaignId: input.campaignId, batchId: input.batchId });
    }
  }, onError: failed });
  const getCode = useAction(getPromotionCodeAction, { onSuccess: ({ data }) => {
    if (data) {
      setCodes({ items: [data], nextCursor: null });
    } else {
      void message.error(t.notFound());
    }
  }, onError: failed });
  const disableCode = useAction(disablePromotionCodeAction, { onSuccess: ({ data }) => {
    if (data?.ok) {
      setCodes((current) => current && ({ ...current, items: current.items.map((code) => code.codeId === data.value.codeId ? data.value : code) }));
      void message.success(t.saved());
    } else {
      void message.error(t.refused( { code: data?.error.code ?? "unknown" }));
    }
  }, onError: failed });
  return { codes, setCodes, codeScope, listCodes, getCode, disableCode };
}

function CodeBatchTable({ page, loading, disabling, onDisable, onViewCodes, onMore }: {
  page: PromotionPage<PromotionCodeBatch> | null; loading: boolean; disabling: boolean;
  onDisable: (input: { batchId: string }) => void; onViewCodes: (batch: PromotionCodeBatch) => void; onMore: () => void;
}) {
  const t = useMessages(clientPromotionAdminMessages);
  const columns: ProColumns<PromotionCodeBatch>[] = [
    { title: t.label(), dataIndex: "label" },
    { title: t.batchId(), dataIndex: "batchId", copyable: true },
    { title: t.campaignId(), dataIndex: "campaignId" },
    { title: t.ruleKey(), dataIndex: "ruleKey" },
    { title: t.count(), dataIndex: "count" },
    { title: t.batchMaximumClaims(), dataIndex: "maximumClaims" },
    { title: t.state(), render: (_, batch) => <Tag>{t.format(batch.disabledAt === null ? "enabled" : "disabled")}</Tag> },
    { title: t.actions(), valueType: "option", render: (_, batch) => <Space>
      <Button onClick={() => onViewCodes(batch)}>{t.viewCodes()}</Button>
      <Popconfirm title={t.disableBatchConfirm()} onConfirm={() => onDisable({ batchId: batch.batchId })}><Button danger disabled={batch.disabledAt !== null || disabling}>{t.disable()}</Button></Popconfirm>
    </Space> },
  ];
  return <>
    <ProTable<PromotionCodeBatch> rowKey="batchId" headerTitle={t.batches()} dataSource={page?.items ?? []} columns={columns} loading={loading} search={false} pagination={false} options={false} scroll={{ x: "max-content" }} />
    {page?.nextCursor && <Button loading={loading} onClick={onMore}>{t.loadMore()}</Button>}
  </>;
}

function CodeTable({ page, loading, disabling, onDisable, onMore }: {
  page: PromotionPage<PromotionCode> | null; loading: boolean; disabling: boolean;
  onDisable: (input: { codeId: string }) => void; onMore: () => void;
}) {
  const t = useMessages(clientPromotionAdminMessages);
  const columns: ProColumns<PromotionCode>[] = [
    { title: t.code(), dataIndex: "code", copyable: true },
    { title: t.codeId(), dataIndex: "codeId", copyable: true },
    { title: t.batchId(), dataIndex: "batchId" },
    { title: t.maximumClaims(), dataIndex: "maximumClaims" },
    { title: t.maximumUserClaims(), dataIndex: "maximumUserClaims" },
    { title: t.startsUtc(), render: (_, code) => new Date(code.startsAt).toISOString() },
    { title: t.endsUtc(), render: (_, code) => new Date(code.endsAt).toISOString() },
    { title: t.state(), render: (_, code) => <Tag>{t.format(code.disabledAt === null ? "enabled" : "disabled")}</Tag> },
    { title: t.actions(), valueType: "option", render: (_, code) => <Popconfirm title={t.disableCodeConfirm()} onConfirm={() => onDisable({ codeId: code.codeId })}><Button danger disabled={code.disabledAt !== null || disabling}>{t.disable()}</Button></Popconfirm> },
  ];
  return <>
    <ProTable<PromotionCode> rowKey="codeId" headerTitle={t.codes()} dataSource={page?.items ?? []} columns={columns} loading={loading} search={false} pagination={false} options={false} scroll={{ x: "max-content" }} />
    {page?.nextCursor && <Button loading={loading} onClick={onMore}>{t.loadMore()}</Button>}
  </>;
}
