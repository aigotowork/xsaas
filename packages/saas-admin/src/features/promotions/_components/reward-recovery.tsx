/** @aiPurpose Inspect persisted rewards and recover only their original fulfillment identities. */
"use client";
import { clientPromotionAdminMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { FormProvider, useForm } from "react-hook-form";
import { ProTable, type ProColumns } from "@ant-design/pro-components";
import { Alert, App, Button, Form, Popconfirm, Space, Tag } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { adminPromotionRewardsListSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { PromotionRewardSummary } from "@xsaas/saas-server/modules/promotion/rewards/contracts.ts";
import type { PromotionPage } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { listPromotionRewardsAction, retryPromotionRewardAction } from "@xsaas/app/generated/browser/admin-promotions.ts";
import { PromotionField } from "./fields";

type RewardFilters = z.output<typeof adminPromotionRewardsListSchema>;

/** @aiPurpose Query original reward terms and preserve targets, expiry and source on retry. @aiUsage Staff-only workspace; a retry response is presented with its actual resulting status. */
export function RewardRecovery() {
  const t = useMessages(clientPromotionAdminMessages);
  const { message } = App.useApp();
  const [page, setPage] = useState<PromotionPage<PromotionRewardSummary> | null>(null);
  const [filters, setFilters] = useState<RewardFilters>({});
  const form = useForm<RewardFilters>({ resolver: zodResolver(adminPromotionRewardsListSchema), defaultValues: {} });
  function failed({ error }: { error: { serverError?: { message: string } } }) {
    void message.error(error.serverError?.message ?? t.failure());
  }
  const list = useAction(listPromotionRewardsAction, { onSuccess: ({ data, input }) => {
    if (data) {
      setPage((current) => input.page?.cursor && current ? { items: [...current.items, ...data.items], nextCursor: data.nextCursor } : data);
    }
  }, onError: failed });
  const retry = useAction(retryPromotionRewardAction, { onSuccess: ({ data }) => {
    if (data) {
      setPage((current) => current && ({ ...current, items: current.items.map((reward) => reward.rewardId === data.rewardId ? data : reward) }));
      void message.info(t.rewardResult( { status: t.format(`rewardStates.${data.status}`) }));
    } else {
      void message.error(t.notFound());
    }
  }, onError: failed });
  const columns: ProColumns<PromotionRewardSummary>[] = [
    { title: t.rewardId(), dataIndex: "rewardId", copyable: true },
    { title: t.campaignId(), dataIndex: "campaignId" },
    { title: t.ruleKey(), dataIndex: "ruleKey" },
    { title: t.occurrences(), dataIndex: "occurrence" },
    { title: t.packageId(), render: (_, reward) => `${reward.packageRef.id}@${reward.packageRef.revision}` },
    { title: t.quantity(), dataIndex: "quantity" },
    { title: t.startsUtc(), render: (_, reward) => new Date(reward.startsAt).toISOString() },
    { title: t.expiresUtc(), render: (_, reward) => reward.expiresAt === null ? "—" : new Date(reward.expiresAt).toISOString() },
    { title: t.assetExpiresUtc(), render: (_, reward) => reward.assetExpiresAt === null ? "—" : new Date(reward.assetExpiresAt).toISOString() },
    { title: t.state(), render: (_, reward) => <Tag>{t.format(`rewardStates.${reward.status}`)}</Tag> },
    { title: t.assetState(), render: (_, reward) => <Tag>{t.format(`displayStates.${reward.displayState}`)}</Tag> },
    { title: t.fulfillmentIds(), render: (_, reward) => reward.fulfillmentIds.join(", ") || "—" },
    { title: t.actions(), valueType: "option", render: (_, reward) => <Popconfirm title={t.retryConfirm()} onConfirm={() => retry.execute({ rewardId: reward.rewardId })}>
      <Button aria-label={t.retryOriginal()} aria-busy={retry.isExecuting && retry.input?.rewardId === reward.rewardId} disabled={retry.isExecuting || reward.status === "succeeded" || reward.status === "canceled"} loading={retry.isExecuting && retry.input?.rewardId === reward.rewardId}>{t.retryOriginal()}</Button>
    </Popconfirm> },
  ];
  return <>
    <FormProvider {...form}><form method="post" onSubmit={form.handleSubmit((input) => {
      const query = { targetUserId: input.targetUserId || undefined, campaignId: input.campaignId || undefined };
      setFilters(query);
      list.execute(query);
    })}><Form component={false} layout="inline">
      <PromotionField<RewardFilters> name="targetUserId" label={t.targetUserId()} />
      <PromotionField<RewardFilters> name="campaignId" label={t.campaignId()} />
      <Button htmlType="submit" type="primary" loading={list.isExecuting}>{t.search()}</Button>
    </Form></form></FormProvider>
    <Alert type="info" showIcon message={t.retryHelp()} />
    <ProTable<PromotionRewardSummary> rowKey="rewardId" dataSource={page?.items ?? []} columns={columns} loading={list.isExecuting} search={false} options={false} pagination={false} scroll={{ x: "max-content" }} />
    {page?.nextCursor && <Space><Button loading={list.isExecuting} onClick={() => list.execute({ ...filters, page: { cursor: page.nextCursor ?? undefined, limit: 25 } })}>{t.loadMore()}</Button></Space>}
  </>;
}
