/** @aiPurpose Find campaigns and perform versioned publication and lifecycle operations in context. */
"use client";
import { clientPromotionAdminMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState } from "react";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { ProTable, type ProColumns } from "@ant-design/pro-components";
import { App, Button, Drawer, Popconfirm, Space, Tag } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { PromotionCampaign, PromotionPage, PromotionResult } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { listPromotionCampaignsAction, publishPromotionAction, setPromotionStateAction } from "@xsaas/app/generated/browser/admin-promotions.ts";
import { CampaignEditor } from "./campaign-editor";

/** @aiPurpose Show persisted campaign state and distinguish publication from activation. @aiUsage Initial page comes from the server; scheduling uses the draft's UTC start and native active state. */
export function CampaignTable({ initial }: { initial: PromotionPage<PromotionCampaign> }) {
  const t = useMessages(clientPromotionAdminMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const [page, setPage] = useState(initial);
  const [previousInitial, setPreviousInitial] = useState(initial);
  const [editor, setEditor] = useState<{ campaign: PromotionCampaign | null } | null>(null);
  if (initial !== previousInitial) {
    setPreviousInitial(initial);
    setPage((current) => ({
      items: mergeCampaignItems({ current: current.items, incoming: initial.items, position: "start" }),
      nextCursor: current.items.some((item) => !initial.items.some((incoming) => incoming.campaignId === item.campaignId))
        ? current.nextCursor : initial.nextCursor,
    }));
  }
  function saved(campaign: PromotionCampaign) {
    setPage((current) => ({ ...current, items: mergeCampaignItems({ current: current.items, incoming: [campaign], position: "start" }) }));
    setEditor(null);
    router.refresh();
  }
  function failed({ error }: { error: { serverError?: { message: string } } }) {
    void message.error(error.serverError?.message ?? t.failure());
  }
  function changed({ data }: { data?: { ok: boolean; error?: { code: string } } }) {
    if (data?.ok) {
      void message.success(t.saved());
      router.refresh();
    } else {
      void message.error(t.refused( { code: data?.error?.code ?? "unknown" }));
    }
  }
  function stateChanged({ data }: { data?: PromotionResult<PromotionCampaign> }) {
    if (data?.ok) {
      setPage((current) => ({ ...current, items: mergeCampaignItems({ current: current.items, incoming: [data.value], position: "start" }) }));
    }
    changed({ data });
  }
  const publish = useAction(publishPromotionAction, { onSuccess: changed, onError: failed });
  const state = useAction(setPromotionStateAction, { onSuccess: stateChanged, onError: failed });
  const more = useAction(listPromotionCampaignsAction, {
    onSuccess: ({ data }) => {
      if (data) {
        setPage((current) => ({ items: mergeCampaignItems({ current: current.items, incoming: data.items, position: "end" }), nextCursor: data.nextCursor }));
      }
    }, onError: failed,
  });
  const pending = publish.isExecuting || state.isExecuting;
  const publishOutcome = publicationOutcome(publish.result);
  const columns: ProColumns<PromotionCampaign>[] = [
    { title: t.name(), dataIndex: ["draft", "name"] },
    { title: t.campaignId(), dataIndex: "campaignId", copyable: true, ellipsis: true },
    { title: t.state(), render: (_, campaign) => <Tag
      data-promotion-state={campaign.state}
      data-promotion-server-version={initial.items.find((item) => item.campaignId === campaign.campaignId)?.draftVersion}
      data-promotion-server-state={initial.items.find((item) => item.campaignId === campaign.campaignId)?.state}>{t.format(`states.${campaign.state}`)}</Tag> },
    { title: t.draftVersion(), dataIndex: "draftVersion" },
    { title: t.activeRevision(), dataIndex: "activeRevision" },
    { title: t.startsUtc(), render: (_, campaign) => new Date(campaign.draft.startsAt).toISOString() },
    { title: t.endsUtc(), render: (_, campaign) => new Date(campaign.draft.endsAt).toISOString() },
    { title: t.actions(), valueType: "option", render: (_, campaign) => <CampaignActions campaign={campaign} pending={pending} publishing={{ input: publish.input, status: publish.status, outcome: publishOutcome }}
      onEdit={() => setEditor({ campaign })} onPublish={publish.execute} onState={state.execute} /> },
  ];
  return <>
    <ProTable<PromotionCampaign> rowKey="campaignId" columns={columns} dataSource={page.items} search={false} pagination={false} options={false} scroll={{ x: "max-content" }} toolBarRender={() => [
      <Button key="new" type="primary" onClick={() => setEditor({ campaign: null })}>{t.newCampaign()}</Button>,
      <Button key="refresh" onClick={() => router.refresh()}>{t.refresh()}</Button>,
    ]} />
    {page.nextCursor && <Button loading={more.isExecuting} onClick={() => more.execute({ page: { limit: 25, cursor: page.nextCursor ?? undefined } })}>{t.loadMore()}</Button>}
    <Drawer open={editor !== null} title={editor?.campaign ? t.edit() : t.newCampaign()} size="large" onClose={() => setEditor(null)}>
      {editor && <CampaignEditor key={`${editor.campaign?.campaignId ?? "new"}:${editor.campaign?.draftVersion ?? 0}`} campaign={editor.campaign} onSaved={saved} />}
    </Drawer>
  </>;
}

function CampaignActions({ campaign, pending, publishing, onEdit, onPublish, onState }: {
  campaign: PromotionCampaign; pending: boolean;
  publishing: { input?: { campaignId: string; expectedVersion: number }; status: string; outcome: string };
  onEdit: () => void; onPublish: (input: { campaignId: string; expectedVersion: number }) => void;
  onState: (input: { campaignId: string; state: "active" | "paused" | "ended" }) => void;
}) {
  const t = useMessages(clientPromotionAdminMessages);
  return <Space wrap>
    <Button size="small" disabled={pending || campaign.state === "ended"} onClick={onEdit}>{t.edit()}</Button>
    <Popconfirm title={t.publishConfirm()} onConfirm={() => onPublish({ campaignId: campaign.campaignId, expectedVersion: campaign.draftVersion })}>
      <Button size="small" disabled={pending || campaign.state === "ended"}
        data-promotion-draft-version={campaign.draftVersion}
        data-promotion-publish-version={publishing.input?.campaignId === campaign.campaignId ? publishing.input.expectedVersion : undefined}
        data-promotion-publish-status={publishing.input?.campaignId === campaign.campaignId ? publishing.status : undefined}
        data-promotion-publish-outcome={publishing.input?.campaignId === campaign.campaignId ? publishing.outcome : undefined}>{t.publish()}</Button>
    </Popconfirm>
    <Popconfirm title={t.activateConfirm()} onConfirm={() => onState({ campaignId: campaign.campaignId, state: "active" })}>
      <Button size="small" disabled={pending || campaign.activeRevision === null || campaign.state === "ended"}>{t.activateSchedule()}</Button>
    </Popconfirm>
    <Button size="small" disabled={pending || campaign.state !== "active"} onClick={() => onState({ campaignId: campaign.campaignId, state: "paused" })}>{t.pause()}</Button>
    <Popconfirm title={t.endConfirm()} onConfirm={() => onState({ campaignId: campaign.campaignId, state: "ended" })}>
      <Button size="small" danger disabled={pending || campaign.activeRevision === null || campaign.state === "ended"}>{t.end()}</Button>
    </Popconfirm>
    </Space>;
}

function publicationOutcome(result: { data?: PromotionResult<unknown>; validationErrors?: unknown; serverError?: unknown }): string {
  if (result.data) {
    return result.data.ok ? "published" : result.data.error.code;
  }
  if (result.validationErrors) {
    return "validation_error";
  }
  return result.serverError ? "server_error" : "none";
}

function mergeCampaignItems({ current, incoming, position }: {
  current: PromotionCampaign[]; incoming: PromotionCampaign[]; position: "start" | "end";
}): PromotionCampaign[] {
  const received = new Map(incoming.map((campaign) => [campaign.campaignId, campaign]));
  const existing = new Set(current.map((campaign) => campaign.campaignId));
  const added = incoming.filter((campaign) => !existing.has(campaign.campaignId));
  const updated = current.map((campaign) => {
    const next = received.get(campaign.campaignId);
    // A late refresh must not replace a newer native mutation receipt.
    return next && next.draftVersion >= campaign.draftVersion ? next : campaign;
  });
  return position === "start" ? [...added, ...updated] : [...updated, ...added];
}
