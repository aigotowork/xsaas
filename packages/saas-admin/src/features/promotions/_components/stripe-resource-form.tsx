/** @aiPurpose Prepare immutable discount operations using verified provider scope and real product/Coupon choices. */
"use client";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientPromotionAdminMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { Controller, FormProvider, useForm, useFormContext, useWatch } from "react-hook-form";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { Alert, App, Button, Collapse, Descriptions, Form, Input, Popconfirm, Select, Space, Spin } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { adminPromotionResourceFormSchema, adminPromotionResourceImportSchema, type AdminPromotionResourceFormInput } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";
import { promotionResourceCommand } from "@xsaas/saas-server/modules/administration/promotion/forms.ts";
import { DISCOUNT_RESOURCE_LIMITS } from "@xsaas/saas-server/modules/promotion/discounts/resources/limits.ts";
import type { CouponTerms, PromotionCodeTerms, DiscountResource, DiscountResourceTerms, DiscountResourcesContext } from "@xsaas/saas-server/modules/promotion/discounts/resources/contracts.ts";
import type { PromotionCampaign, PromotionPage } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { preparePromotionResourceAction, createPromotionResourceAction, importPromotionResourceAction, readPromotionResourceContextAction, listPromotionCampaignsAction } from "@xsaas/app/generated/browser/admin-promotions.ts";
import { PromotionField } from "./fields";

/** @aiPurpose Capture provider terms while deriving scope and immutable rule binding. @aiUsage Campaign entry supplies readonly binding; standalone entry selects an existing draft. Keep original requestKey on uncertain results. */
export function StripeResourceForm({ onStored, binding }: { onStored: (resource: DiscountResource) => void; binding?: CampaignResourceBinding }) {
  const t = useMessages(clientPromotionAdminMessages);
  const { message } = App.useApp();
  const [providerObjectId, setProviderObjectId] = useState("");
  const { form, terms, scope, context, contextFailure, contextAction, loadContext, products } = useResourceForm({ binding });
  function changed({ data }: { data?: { ok: true; value: DiscountResource } | { ok: false; error: { code: string } } }) {
    if (data?.ok) {
      void message.info(t.resourceResult( { status: t.format(`resourceStates.${data.value.status}`) }));
      onStored(data.value);
    } else {
      void message.error(t.refused( { code: data?.error.code ?? "unknown" }));
    }
  }
  function failed({ error }: { error: { serverError?: { message: string } } }) {
    void message.error(error.serverError?.message ?? t.failure());
  }
  const prepare = useAction(preparePromotionResourceAction, { onSuccess: changed, onError: failed });
  const create = useAction(createPromotionResourceAction, { onSuccess: changed, onError: failed });
  const importer = useAction(importPromotionResourceAction, { onSuccess: changed, onError: failed });
  const pending = prepare.isExecuting || create.isExecuting || importer.isExecuting;
  const unavailable = pending || !context || contextAction.isExecuting;
  const confirm = t.providerWriteConfirm( { account: scope.accountId, mode: scope.mode });
  function importResource(input: AdminPromotionResourceFormInput) {
    const parsed = adminPromotionResourceImportSchema.safeParse({ ...promotionResourceCommand(input), providerObjectId });
    if (parsed.success) {
      importer.execute(parsed.data);
    } else {
      void message.error(t.invalid());
    }
  }
  return <FormProvider {...form}><form method="post" onSubmit={(event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!unavailable) {
      void form.handleSubmit((input) => prepare.execute(promotionResourceCommand(input)))(event);
    }
  }}>
    <Form component={false} layout="vertical" disabled={unavailable}>
      <ResourceContextStatus context={context} loading={contextAction.isExecuting} failure={contextFailure} onRefresh={() => loadContext({})} />
      <ResourceCampaignBinding binding={binding} />
      <Form.Item label={t.kind()}><Select aria-label={t.kind()} value={terms.kind} onChange={(kind) => form.setValue("terms", kind === "coupon" ? newCoupon() : { kind: "promotion_code", couponResourceId: "", code: "", customerId: null, expiresAt: null, maxRedemptions: null, firstTimeTransaction: false, minimumAmountMinor: null, minimumAmountCurrency: null })} options={[{ value: "coupon", label: t.coupon() }, { value: "promotion_code", label: t.promotion_code() }]} /></Form.Item>
      {terms.kind === "coupon" ? <CouponFields terms={terms} products={products} /> : <PromotionCodeFields terms={terms} context={context} loadContext={loadContext} />}
      <PromotionField<AdminPromotionResourceFormInput> name="terms.maxRedemptions" label={t.maxRedemptions()} kind="number" nullable />
      <Alert showIcon type="info" message={t.resourceLimitsHelp()} />
      <Space wrap>
        <Button htmlType="submit" loading={prepare.isExecuting} disabled={unavailable}>{t.prepare()}</Button>
        <Popconfirm title={confirm} onConfirm={form.handleSubmit((input) => create.execute(promotionResourceCommand(input)))}><Button type="primary" disabled={unavailable} loading={create.isExecuting}>{t.create()}</Button></Popconfirm>
      </Space>
      <Collapse items={[{ key: "advanced", label: t.advancedResource(), children: <>
        <Descriptions size="small" column={1} items={[{ key: "request", label: t.requestKey(), children: form.getValues("requestKey") }]} />
        {terms.kind === "promotion_code" && <PromotionField<AdminPromotionResourceFormInput> name="terms.customerId" label={t.customerId()} maxLength={DISCOUNT_RESOURCE_LIMITS.identifierLength} nullable />}
        <Form.Item label={t.providerObjectId()}><Input aria-label={t.providerObjectId()} value={providerObjectId} maxLength={DISCOUNT_RESOURCE_LIMITS.identifierLength} onChange={(event) => setProviderObjectId(event.target.value)} /></Form.Item>
        <Popconfirm title={confirm} onConfirm={form.handleSubmit(importResource)}><Button disabled={unavailable || !providerObjectId} loading={importer.isExecuting}>{t.import()}</Button></Popconfirm>
      </> }]} />
      {Object.keys(form.formState.errors).length > 0 && <Alert type="error" showIcon message={t.invalid()} />}
    </Form>
  </form></FormProvider>;
}

function useResourceForm({ binding }: { binding?: CampaignResourceBinding }) {
  const t = useMessages(clientPromotionAdminMessages);
  const [context, setContext] = useState<DiscountResourcesContext | null>(null);
  const [contextFailure, setContextFailure] = useState("");
  const form = useForm<AdminPromotionResourceFormInput>({ resolver: zodResolver(adminPromotionResourceFormSchema), defaultValues: {
    scope: { provider: "stripe", accountId: "", mode: "test" }, campaignId: binding?.campaignId ?? "", campaignRevision: binding?.revision ?? 1, ruleKey: binding?.ruleKey ?? "", requestKey: createRandomId(), terms: newCoupon(),
  } });
  const terms = useWatch({ control: form.control, name: "terms" });
  const scope = useWatch({ control: form.control, name: "scope" });
  const contextAction = useAction(readPromotionResourceContextAction, {
    onSuccess: ({ data, input }) => {
      if (data) {
        setContext((current) => input.couponCursor && current ? { ...data, coupons: { ...data.coupons, items: [...current.coupons.items, ...data.coupons.items] } } : data);
        form.setValue("scope", data.scope);
        setContextFailure("");
      }
    },
    onError: ({ error }) => {
      setContext(null);
      setContextFailure(error.serverError?.message ?? t.contextUnavailable());
    },
  });
  const loadContext = contextAction.execute;
  useEffect(() => { loadContext({}); }, [loadContext]);
  const products = [...new Map((context?.products ?? []).map((product) => [product.productId, { value: product.productId, label: product.label }])).values()];
  return { form, terms, scope, context, contextFailure, contextAction, loadContext, products };
}

function ResourceContextStatus({ context, loading, failure, onRefresh }: {
  context: DiscountResourcesContext | null; loading: boolean; failure: string; onRefresh: () => void;
}) {
  const t = useMessages(clientPromotionAdminMessages);
  return <>
    {loading && <Spin tip={t.loadingContext()}><div /></Spin>}
    {failure && <Alert showIcon type="error" message={failure} description={t.contextUnavailable()} action={<Button disabled={false} onClick={onRefresh}>{t.refresh()}</Button>} />}
    <Descriptions size="small" column={2} items={[
      { key: "account", label: t.accountId(), children: context?.scope.accountId ?? "—" },
      { key: "mode", label: t.mode(), children: context ? t.format(context.scope.mode === "test" ? "testMode" : "liveMode") : "—" },
    ]} />
    {context && (!context.productsComplete || context.warnings.length > 0) && <Alert showIcon type="warning" message={t.contextIncomplete()} description={context.warnings.map((warning) => t.format(`contextWarnings.${warning.code}`)).join(" ")} />}
  </>;
}

function CouponFields({ terms, products }: { terms: CouponTerms; products: Array<{ value: string; label: string }> }) {
  const t = useMessages(clientPromotionAdminMessages);
  const form = useFormContext<AdminPromotionResourceFormInput>();
  return <>
    <Form.Item label={t.discount()}><Select aria-label={t.discount()} value={terms.discount.kind} onChange={(kind) => form.setValue("terms", { ...terms, discount: kind === "percent" ? { kind, basisPoints: 1000 } : { kind: "amount", amountMinor: 100, currency: "usd" } })} options={[{ value: "percent", label: t.basisPoints() }, { value: "amount", label: t.amountMinor() }]} /></Form.Item>
    {terms.discount.kind === "percent" ? <PromotionField<AdminPromotionResourceFormInput> name="terms.discount.basisPoints" label={t.basisPoints()} kind="number" /> : <Space wrap>
      <PromotionField<AdminPromotionResourceFormInput> name="terms.discount.amountMinor" label={t.amountMinor()} kind="number" />
      <PromotionField<AdminPromotionResourceFormInput> name="terms.discount.currency" label={t.currency()} maxLength={3} />
    </Space>}
    <Form.Item label={t.duration()}><Select aria-label={t.duration()} value={terms.duration.kind} onChange={(kind) => form.setValue("terms", { ...terms, duration: kind === "repeating" ? { kind, months: 1 } : { kind: kind === "once" ? "once" : "forever" } })} options={(["once", "forever", "repeating"] as const).map((value) => ({ value, label: t.format(value) }))} /></Form.Item>
    {terms.duration.kind === "repeating" && <PromotionField<AdminPromotionResourceFormInput> name="terms.duration.months" label={t.months()} kind="number" />}
    <Controller control={form.control} name="terms.productIds" render={({ field, fieldState }) => <Form.Item label={t.eligibleProducts()} validateStatus={fieldState.invalid ? "error" : undefined} help={fieldState.invalid ? t.invalid() : undefined}>
      <Select aria-label={t.eligibleProducts()} virtual={false} mode="multiple" value={field.value} onChange={field.onChange} options={products} optionFilterProp="label" maxCount={DISCOUNT_RESOURCE_LIMITS.products} />
    </Form.Item>} />
    <PromotionField<AdminPromotionResourceFormInput> name="terms.redeemBy" label={t.redeemByUtc()} kind="utc" nullable />
  </>;
}

function PromotionCodeFields({ terms, context, loadContext }: {
  terms: PromotionCodeTerms; context: DiscountResourcesContext | null; loadContext: (input: { couponCursor?: string }) => void;
}) {
  const t = useMessages(clientPromotionAdminMessages);
  const form = useFormContext<AdminPromotionResourceFormInput>();
  return <>
    <Controller control={form.control} name="terms.couponResourceId" render={({ field, fieldState }) => <Form.Item label={t.parentCoupon()} validateStatus={fieldState.invalid ? "error" : undefined} help={fieldState.invalid ? t.invalid() : undefined}>
      <Space wrap>
        <Select aria-label={t.parentCoupon()} value={field.value || undefined} onChange={(value) => {
          const coupon = context?.coupons.items.find((item) => item.operationId === value);
          if (coupon) {
            form.setValue("terms", { ...terms, couponResourceId: value, expiresAt: coupon.terms.redeemBy, maxRedemptions: coupon.terms.maxRedemptions }, { shouldDirty: true });
          }
        }} options={context?.coupons.items.map((coupon) => ({ value: coupon.operationId, label: `${coupon.label} · ${coupon.operationId}` }))} showSearch optionFilterProp="label" />
        {context?.coupons.nextCursor && <Button onClick={() => loadContext({ couponCursor: context.coupons.nextCursor ?? undefined })}>{t.loadMore()}</Button>}
      </Space>
    </Form.Item>} />
    <PromotionField<AdminPromotionResourceFormInput> name="terms.code" label={t.code()} maxLength={DISCOUNT_RESOURCE_LIMITS.codeLength} />
    <PromotionField<AdminPromotionResourceFormInput> name="terms.expiresAt" label={t.expiresUtc()} kind="utc" nullable />
    <PromotionField<AdminPromotionResourceFormInput> name="terms.firstTimeTransaction" label={t.firstTimeTransaction()} kind="boolean" />
    <PromotionField<AdminPromotionResourceFormInput> name="terms.minimumAmountMinor" label={t.minimumAmountMinor()} kind="number" nullable />
    <PromotionField<AdminPromotionResourceFormInput> name="terms.minimumAmountCurrency" label={t.currency()} maxLength={3} nullable />
  </>;
}

function ResourceCampaignBinding({ binding }: { binding?: CampaignResourceBinding }) {
  const t = useMessages(clientPromotionAdminMessages);
  const { control, setValue } = useFormContext<AdminPromotionResourceFormInput>();
  const campaignId = useWatch({ control, name: "campaignId" });
  const ruleKey = useWatch({ control, name: "ruleKey" });
  const revision = useWatch({ control, name: "campaignRevision" });
  const [page, setPage] = useState<PromotionPage<PromotionCampaign>>({ items: [], nextCursor: null });
  const [failure, setFailure] = useState("");
  const list = useAction(listPromotionCampaignsAction, {
    onSuccess: ({ data, input }) => {
      if (data) {
        setPage((current) => input.page?.cursor ? { items: [...current.items, ...data.items], nextCursor: data.nextCursor } : data);
        setFailure("");
      }
    }, onError: ({ error }) => setFailure(error.serverError?.message ?? t.failure()),
  });
  const load = list.execute;
  useEffect(() => {
    if (!binding) {
      load({ page: { limit: 25 } });
    }
  }, [binding, load]);
  const campaign = page.items.find((item) => item.campaignId === campaignId);
  const rules = campaign?.draft.rules.filter((rule) => rule.kind === "checkout_discount") ?? [];
  if (binding) {
    return <Descriptions size="small" column={1} items={[
      { key: "campaign", label: t.campaignId(), children: binding.campaignId },
      { key: "revision", label: t.intendedRevision(), children: binding.revision },
      { key: "rule", label: t.ruleKey(), children: binding.ruleKey },
    ]} />;
  }
  return <>
    {failure && <Alert showIcon type="error" message={failure} />}
    <Form.Item label={t.campaigns()}><Space wrap>
      <Select aria-label={t.campaigns()} value={campaignId || undefined} options={page.items.map((item) => ({ value: item.campaignId, label: item.draft.name }))} onChange={(value) => {
        const selected = page.items.find((item) => item.campaignId === value);
        if (selected) {
          setValue("campaignId", selected.campaignId);
          setValue("campaignRevision", (selected.activeRevision ?? 0) + 1);
          setValue("ruleKey", selected.draft.rules.find((rule) => rule.kind === "checkout_discount")?.key ?? "");
        }
      }} showSearch optionFilterProp="label" />
      <Button loading={list.isExecuting} onClick={() => load({ page: { limit: 25 } })}>{t.refresh()}</Button>
      {page.nextCursor && <Button loading={list.isExecuting} onClick={() => load({ page: { cursor: page.nextCursor ?? undefined, limit: 25 } })}>{t.loadMore()}</Button>}
    </Space></Form.Item>
    <Form.Item label={t.rule()}><Select aria-label={t.rule()} value={ruleKey || undefined} options={rules.map((rule) => ({ value: rule.key, label: rule.key }))} onChange={(value) => setValue("ruleKey", value)} /></Form.Item>
    <Descriptions size="small" column={1} items={[{ key: "revision", label: t.intendedRevision(), children: revision }]} />
  </>;
}

function newCoupon(): DiscountResourceTerms {
  return { kind: "coupon", discount: { kind: "percent", basisPoints: 1000 }, duration: { kind: "once" }, productIds: [], maxRedemptions: null, redeemBy: null };
}

interface CampaignResourceBinding { campaignId: string; revision: number; ruleKey: string }
