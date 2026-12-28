/** @aiPurpose Inspect durable Stripe discount operations and reconcile uncertain writes before retry. */
"use client";
import { clientPromotionAdminMessages, type ClientPromotionAdminMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState } from "react";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { ProTable, type ProColumns } from "@ant-design/pro-components";
import { Alert, App, Button, Descriptions, Drawer, Input, Popconfirm, Select, Space, Tag } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { CouponTerms, PromotionCodeTerms, DiscountResource, DiscountResourceStatus, DiscountResourceResult, PrepareDiscountResourceInput } from "@xsaas/saas-server/modules/promotion/discounts/resources/contracts.ts";
import type { PromotionPage } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { listPromotionResourcesAction, getPromotionResourceAction, createPromotionResourceAction, disablePromotionResourceAction, syncPromotionResourceAction, recoverPromotionResourceAction } from "@xsaas/app/generated/browser/admin-promotions.ts";
import { StripeResourceForm } from "./stripe-resource-form";

const RESOURCE_STATUSES = ["prepared", "writing", "unknown", "ready", "disabled", "needs_attention"] as const;

/** @aiPurpose Provide prepare/create/import, durable lookup, disable, sync and original-operation recovery. @aiUsage History reads work without Stripe; provider operations show their actual durable status. */
export function StripeResources() {
  const t = useMessages(clientPromotionAdminMessages);
  const { message } = App.useApp();
  const [page, setPage] = useState<PromotionPage<DiscountResource> | null>(null);
  const [status, setStatus] = useState<DiscountResourceStatus | undefined>();
  const [listedStatus, setListedStatus] = useState<DiscountResourceStatus | undefined>();
  const [operationId, setOperationId] = useState("");
  const [selected, setSelected] = useState<DiscountResource | null>(null);
  const [creating, setCreating] = useState(false);
  function failed({ error }: { error: { serverError?: { message: string } } }) {
    void message.error(error.serverError?.message ?? t.failure());
  }
  function stored(resource: DiscountResource) {
    setSelected(resource);
    setPage((current) => current && ({ ...current, items: current.items.map((item) => item.operationId === resource.operationId ? resource : item) }));
  }
  function changed({ data }: { data?: { ok: true; value: DiscountResource } | { ok: false; error: { code: string } } }) {
    if (data?.ok) {
      stored(data.value);
      void message.info(t.resourceResult( { status: t.format(`resourceStates.${data.value.status}`) }));
    } else {
      void message.error(t.refused( { code: data?.error.code ?? "unknown" }));
    }
  }
  const list = useAction(listPromotionResourcesAction, { onSuccess: ({ data, input }) => {
    if (data) {
      setPage((current) => input.page?.cursor && current ? { items: [...current.items, ...data.items], nextCursor: data.nextCursor } : data);
      setListedStatus(input.status);
    }
  }, onError: failed });
  const get = useAction(getPromotionResourceAction, { onSuccess: ({ data }) => {
    if (data) {
      stored(data);
    } else {
      void message.error(t.notFound());
    }
  }, onError: failed });
  const { pending, commands } = useResourceCommands({ onChanged: changed, onFailed: failed });
  return <>
    <Space wrap>
      <Button type="primary" onClick={() => setCreating(true)}>{t.newResource()}</Button>
      <Select aria-label={t.state()} allowClear value={status} onChange={setStatus} options={RESOURCE_STATUSES.map((value) => ({ value, label: t.format(`resourceStates.${value}`) }))} />
      <Button loading={list.isExecuting} onClick={() => list.execute({ status, page: { limit: 25 } })}>{t.search()}</Button>
      <Input aria-label={t.operationId()} value={operationId} maxLength={128} onChange={(event) => setOperationId(event.target.value)} />
      <Button disabled={!operationId} loading={get.isExecuting} onClick={() => get.execute({ operationId })}>{t.get()}</Button>
    </Space>
    <Alert type="info" showIcon message={t.unknownHelp()} />
    <ResourceTable page={page} loading={list.isExecuting} pending={pending} commands={commands} onSelected={setSelected} />
    {page?.nextCursor && <Button loading={list.isExecuting} onClick={() => list.execute({ status: listedStatus, page: { cursor: page.nextCursor ?? undefined, limit: 25 } })}>{t.loadMore()}</Button>}
    <Drawer title={t.newResource()} open={creating} size="large" onClose={() => setCreating(false)} destroyOnHidden>
      {creating && <StripeResourceForm onStored={(resource) => {
        stored(resource);
        setCreating(false);
        list.execute({ status, page: { limit: 25 } });
      }} />}
    </Drawer>
    <ResourceDetailsDrawer selected={selected} pending={pending} commands={commands} onClose={() => setSelected(null)} />
  </>;
}

function useResourceCommands({ onChanged, onFailed }: {
  onChanged: (result: { data?: DiscountResourceResult<DiscountResource> }) => void;
  onFailed: (result: { error: { serverError?: { message: string } } }) => void;
}) {
  const create = useAction(createPromotionResourceAction, { onSuccess: onChanged, onError: onFailed });
  const disable = useAction(disablePromotionResourceAction, { onSuccess: onChanged, onError: onFailed });
  const sync = useAction(syncPromotionResourceAction, { onSuccess: onChanged, onError: onFailed });
  const recover = useAction(recoverPromotionResourceAction, { onSuccess: onChanged, onError: onFailed });
  const pending = create.isExecuting || disable.isExecuting || sync.isExecuting || recover.isExecuting;
  const commands = { onCreate: create.execute, onSync: sync.execute, onRecover: recover.execute, onDisable: disable.execute };
  return { pending, commands };
}

function ResourceTable({ page, loading, pending, commands, onSelected }: {
  page: PromotionPage<DiscountResource> | null; loading: boolean; pending: boolean; commands: ResourceCommands; onSelected: (resource: DiscountResource) => void;
}) {
  const t = useMessages(clientPromotionAdminMessages);
  const columns: ProColumns<DiscountResource>[] = [
    { title: t.operationId(), dataIndex: "operationId", copyable: true, render: (_, resource) => <Button type="link" onClick={() => onSelected(resource)}>{resource.operationId}</Button> },
    { title: t.accountId(), dataIndex: "accountId" },
    { title: t.mode(), dataIndex: "mode" },
    { title: t.kind(), render: (_, resource) => t.format(resource.kind) },
    { title: t.revisionId(), dataIndex: "revisionId" },
    { title: t.providerObjectId(), dataIndex: "providerObjectId", copyable: true },
    { title: t.state(), render: (_, resource) => <Tag>{t.format(`resourceStates.${resource.status}`)}</Tag> },
    { title: t.lastError(), dataIndex: "lastError" },
    { title: t.verifiedUtc(), render: (_, resource) => resource.verifiedAt === null ? "—" : new Date(resource.verifiedAt).toISOString() },
    { title: t.actions(), valueType: "option", render: (_, resource) => <ResourceActions {...commands} resource={resource} pending={pending} /> },
  ];
  return <ProTable<DiscountResource> rowKey="operationId" dataSource={page?.items ?? []} columns={columns} loading={loading} search={false} options={false} pagination={false} scroll={{ x: "max-content" }} />;
}

function ResourceDetailsDrawer({ selected, pending, commands, onClose }: {
  selected: DiscountResource | null; pending: boolean; commands: ResourceCommands; onClose: () => void;
}) {
  const t = useMessages(clientPromotionAdminMessages);
  return <Drawer title={t.resourceDetails()} open={selected !== null} size="large" onClose={onClose} destroyOnHidden footer={selected && <ResourceActions {...commands} resource={selected} pending={pending} />}>
    {selected && <ResourceDetails resource={selected} />}
    </Drawer>;
}

function ResourceActions({ resource, pending, onCreate, onSync, onRecover, onDisable }: ResourceCommands & { resource: DiscountResource; pending: boolean }) {
  const t = useMessages(clientPromotionAdminMessages);
  return <Space wrap>
    {resource.status === "prepared" && resource.specification.source === "create" && <Popconfirm title={t.providerWriteConfirm( { mode: resource.mode, account: resource.accountId })} onConfirm={() => onCreate({ scope: { provider: "stripe", accountId: resource.accountId, mode: resource.mode }, revisionId: resource.revisionId, requestKey: resource.requestKey, terms: resource.specification.terms })}>
      <Button disabled={pending}>{t.createPrepared()}</Button>
    </Popconfirm>}
    <Button disabled={pending} onClick={() => onSync({ operationId: resource.operationId })}>{t.sync()}</Button>
    <Button disabled={pending} onClick={() => onRecover({ operationId: resource.operationId })}>{t.recover()}</Button>
    <Popconfirm title={t.disableConfirm()} onConfirm={() => onDisable({ operationId: resource.operationId })}>
      <Button danger disabled={pending || resource.status === "disabled"}>{t.disable()}</Button>
    </Popconfirm>
  </Space>;
}

function ResourceDetails({ resource }: { resource: DiscountResource }) {
  const t = useMessages(clientPromotionAdminMessages);
  const terms = resource.specification.terms;
  const items = [
    { key: "operation", label: t.operationId(), children: resource.operationId },
    { key: "request", label: t.requestKey(), children: resource.requestKey },
    { key: "object", label: t.providerObjectId(), children: resource.providerObjectId ?? "—" },
    { key: "scope", label: t.accountId(), children: `${resource.accountId} / ${resource.mode}` },
    { key: "revision", label: t.revisionId(), children: resource.revisionId },
    { key: "status", label: t.state(), children: t.format(`resourceStates.${resource.status}`) },
    { key: "desired", label: t.desiredState(), children: t.format(resource.desiredState) },
    { key: "error", label: t.lastError(), children: resource.lastError ?? "—" },
    { key: "max", label: t.maxRedemptions(), children: terms.maxRedemptions ?? "—" },
  ];
  items.push(...(terms.kind === "coupon" ? couponDescriptionItems({ terms, t }) : promotionCodeDescriptionItems({ terms, t })));
  return <section aria-label={t.resourceDetails()} tabIndex={0}>
    <Descriptions bordered column={1} items={items} />
  </section>;
}

function couponDescriptionItems({ terms, t }: { terms: CouponTerms; t: ClientPromotionAdminMessages }) {
  return [
    { key: "discount", label: t.discount(), children: terms.discount.kind === "percent" ? `${terms.discount.basisPoints} ${t.basisPoints()}` : `${terms.discount.amountMinor} ${terms.discount.currency} ${t.minorUnits()}` },
    { key: "duration", label: t.duration(), children: terms.duration.kind === "repeating" ? `${t.repeating()} / ${terms.duration.months} ${t.months()}` : t.format(terms.duration.kind) },
    { key: "products", label: t.productIds(), children: terms.productIds.join(", ") || "—" },
    { key: "expiry", label: t.redeemByUtc(), children: terms.redeemBy === null ? "—" : new Date(terms.redeemBy).toISOString() },
  ];
}

function promotionCodeDescriptionItems({ terms, t }: { terms: PromotionCodeTerms; t: ClientPromotionAdminMessages }) {
  return [
    { key: "code", label: t.code(), children: terms.code },
    { key: "coupon", label: t.couponResourceId(), children: terms.couponResourceId },
    { key: "customer", label: t.customerId(), children: terms.customerId ?? "—" },
    { key: "expiry", label: t.expiresUtc(), children: terms.expiresAt === null ? "—" : new Date(terms.expiresAt).toISOString() },
    { key: "first", label: t.firstTimeTransaction(), children: t.format(terms.firstTimeTransaction ? "yes" : "no") },
    { key: "minimum", label: t.minimumAmountMinor(), children: terms.minimumAmountMinor === null ? "—" : `${terms.minimumAmountMinor} ${terms.minimumAmountCurrency}` },
  ];
}

interface ResourceCommands {
  onCreate: (input: PrepareDiscountResourceInput) => void;
  onSync: (input: { operationId: string }) => void;
  onRecover: (input: { operationId: string }) => void;
  onDisable: (input: { operationId: string }) => void;
}
