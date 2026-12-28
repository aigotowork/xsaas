/** @aiPurpose Edit bounded campaign terms and rule-specific reward promises without freeform JSON. */
"use client";
import { clientPromotionAdminMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { FormProvider, useFieldArray, useForm, useFormContext, useWatch, type UseFieldArrayReturn } from "react-hook-form";
import { Alert, App, Button, Card, Divider, Drawer, Form, Select, Space, Switch } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { adminPromotionTermsSchema, type AdminPromotionTerms } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";
import { PROMOTION_MAX_RULES, PROMOTION_MAX_PRODUCT_REFS, PROMOTION_CAMPAIGN_NAME_MAX_LENGTH } from "@xsaas/saas-server/modules/promotion/schemas/campaign.ts";
import type { PromotionCampaign, PromotionResult, PromotionRule, PromotionRewardTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { promotionPreviewMatchesTerms } from "@xsaas/saas-server/modules/administration/promotion/forms.ts";
import { promotionSupportsProductConditions } from "@xsaas/saas-server/modules/promotion/campaigns/policy.ts";
import { createPromotionDraftAction, updatePromotionDraftAction, previewPromotionDraftAction, listPromotionResourcesAction } from "@xsaas/app/generated/browser/admin-promotions.ts";
import { ReferralPaymentFields } from "./referral-payment-fields";
import { StripeResourceForm } from "./stripe-resource-form";
import { CHECKOUT_SESSION_MIN_SECONDS, checkoutDiscountRevisionId } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import type { DiscountResource } from "@xsaas/saas-server/modules/promotion/discounts/resources/contracts.ts";
import { PromotionField } from "./fields";

const RULE_KINDS = ["onboarding", "referral_registration", "referral_payment", "check_in", "redeem_package", "checkout_discount"] as const;

/** @aiPurpose Capture all supported campaign fields with optimistic draft versions. @aiUsage Mount with a stable campaign/version key; onSaved refreshes the parent collection. */
export function CampaignEditor({ campaign, onSaved }: { campaign: PromotionCampaign | null; onSaved: (campaign: PromotionCampaign) => void }) {
  const t = useMessages(clientPromotionAdminMessages);
  const { message } = App.useApp();
  const form = useForm<AdminPromotionTerms>({ resolver: zodResolver(adminPromotionTermsSchema), defaultValues: campaign?.draft ?? newTerms() });
  const currentTerms = useWatch({ control: form.control });
  const rules = useFieldArray({ control: form.control, name: "rules" });
  function saved({ data }: { data?: PromotionResult<PromotionCampaign> }) {
    if (data?.ok) {
      void message.success(t.saved());
      onSaved(data.value);
    } else {
      void message.error(t.refused( { code: data?.error?.code ?? "unknown" }));
    }
  }
  function failed({ error }: { error: { serverError?: { message: string } } }) {
    void message.error(error.serverError?.message ?? t.failure());
  }
  const create = useAction(createPromotionDraftAction, { onSuccess: saved, onError: failed });
  const update = useAction(updatePromotionDraftAction, { onSuccess: saved, onError: failed });
  const preview = useAction(previewPromotionDraftAction, { onError: failed });
  const pending = create.isExecuting || update.isExecuting || preview.isExecuting;
  const previewIsCurrent = promotionPreviewMatchesTerms({ previewTerms: preview.input?.terms, currentTerms });
  const previewResult = previewIsCurrent ? preview.result.data : undefined;
  return <FormProvider {...form}>
    <form method="post" data-promotion-preview-status={preview.status} data-promotion-preview-current={previewIsCurrent} onSubmit={form.handleSubmit((terms) => {
      if (campaign) {
        update.execute({ campaignId: campaign.campaignId, expectedVersion: campaign.draftVersion, terms });
      } else {
        create.execute({ terms });
      }
    })} onChange={() => preview.reset()}>
      <Form component={false} layout="vertical" disabled={pending}>
        <PromotionField<AdminPromotionTerms> name="name" label={t.name()} maxLength={PROMOTION_CAMPAIGN_NAME_MAX_LENGTH} />
        <div className="grid gap-4 md:grid-cols-2">
          <PromotionField<AdminPromotionTerms> name="startsAt" label={t.startsUtc()} kind="utc" />
          <PromotionField<AdminPromotionTerms> name="endsAt" label={t.endsUtc()} kind="utc" />
          <PromotionField<AdminPromotionTerms> name="limits.campaignClaims" label={t.campaignClaims()} kind="number" />
          <PromotionField<AdminPromotionTerms> name="limits.userClaims" label={t.userClaims()} kind="number" />
          <PromotionField<AdminPromotionTerms> name="limits.userPeriodClaims" label={t.userPeriodClaims()} kind="number" />
          <PromotionField<AdminPromotionTerms> name="limits.budgetUnits" label={t.budgetUnits()} kind="number" />
        </div>
        <CampaignRuleList rules={rules} campaign={campaign} pending={pending} />
        <Space wrap>
          <Button disabled={pending || rules.fields.length >= PROMOTION_MAX_RULES} onClick={() => rules.append(newRule())}>{t.addRule()}</Button>
          <Button disabled={pending} onClick={form.handleSubmit((terms) => preview.execute({ terms }))}>{t.preview()}</Button>
          <Button htmlType="submit" type="primary" loading={create.isExecuting || update.isExecuting} disabled={pending}>{t.saveDraft()}</Button>
        </Space>
        {Object.keys(form.formState.errors).length > 0 && <Alert type="error" showIcon message={t.invalid()} />}
        <CampaignPreview result={previewResult} />
      </Form>
    </form>
  </FormProvider>;
}

function CampaignPreview({ result }: { result?: PromotionResult<{ terms: AdminPromotionTerms }> }) {
  const t = useMessages(clientPromotionAdminMessages);
  return result && <Alert showIcon type={result.ok ? "success" : "error"} message={result.ok ? t.previewValid() : t.refused( { code: result.error.code })} />;
}

function CampaignRuleList({ rules, campaign, pending }: {
  rules: UseFieldArrayReturn<AdminPromotionTerms, "rules">; campaign: PromotionCampaign | null; pending: boolean;
}) {
  const t = useMessages(clientPromotionAdminMessages);
  return <>{rules.fields.map((rule, index) => <Card key={rule.id} size="small" title={`${t.rule()} ${index + 1}`} extra={<Button danger disabled={rules.fields.length === 1 || pending} onClick={() => rules.remove(index)}>{t.remove()}</Button>}>
    <RuleFields index={index} campaign={campaign} />
  </Card>)}</>;
}

function RuleFields({ index, campaign }: { index: number; campaign: PromotionCampaign | null }) {
  const t = useMessages(clientPromotionAdminMessages);
  const { control, setValue } = useFormContext<AdminPromotionTerms>();
  const rule = useWatch({ control, name: `rules.${index}` });
  const supportsProducts = promotionSupportsProductConditions(rule.kind);
  function changeKind(kind: PromotionRule["kind"]) {
    setValue(`rules.${index}`, {
      ...rule,
      kind,
      reward: kind === "checkout_discount" || kind === "referral_payment" ? undefined : rule.reward ?? newReward(),
      schedule: kind === "checkout_discount" || kind === "referral_payment" ? undefined : rule.schedule,
      checkIn: kind === "check_in" ? rule.checkIn ?? { kind: "calendar_day", timeZone: "UTC" } : undefined,
      checkoutDiscount: kind === "checkout_discount" ? rule.checkoutDiscount : undefined,
      referralPayment: kind === "referral_payment" ? rule.referralPayment ?? { firstPayments: 3, waitingSeconds: 0, paymentWindowSeconds: 7776000, combinesWithDiscount: false, productRefs: [{ id: "", revision: 1 }], reward: { kind: "fixed_package", terms: newReward() } } : undefined,
    }, { shouldDirty: true });
  }
  return <>
    <div className="grid gap-4 md:grid-cols-2">
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.key`} label={t.ruleKey()} />
      <Form.Item label={t.kind()}>
        <Select aria-label={t.kind()} value={rule.kind} onChange={changeKind} options={RULE_KINDS.map((value) => ({ value, label: t.format(`kinds.${value}`) }))} />
      </Form.Item>
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.conditions.verifiedOnly`} label={t.verifiedOnly()} kind="boolean" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.conditions.personalOnly`} label={t.personalOnly()} kind="boolean" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.conditions.registeredAfter`} label={t.registeredAfter()} kind="utc" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.conditions.registeredBefore`} label={t.registeredBefore()} kind="utc" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.combinesWithReferral`} label={t.combinesWithReferral()} kind="boolean" />
    </div>
    {!supportsProducts && <Alert type={rule.conditions.productRefs?.length ? "warning" : "info"} showIcon message={t.productConditionsUnavailable()} />}
    {rule.conditions.productRefs?.length ? <ProductConditions index={index} canAdd={supportsProducts} /> : supportsProducts && <Button onClick={() => setValue(`rules.${index}.conditions.productRefs`, [{ id: "", revision: 1 }], { shouldDirty: true })}>{t.addProduct()}</Button>}
    {rule.reward && <>
      <Divider>{t.reward()}</Divider>
      <div className="grid gap-4 md:grid-cols-2">
        <PromotionField<AdminPromotionTerms> name={`rules.${index}.reward.packageRef.id`} label={t.packageId()} />
        <PromotionField<AdminPromotionTerms> name={`rules.${index}.reward.packageRef.revision`} label={t.packageRevision()} kind="number" />
        <PromotionField<AdminPromotionTerms> name={`rules.${index}.reward.quantity`} label={t.quantity()} kind="number" />
        <PromotionField<AdminPromotionTerms> name={`rules.${index}.reward.budgetUnits`} label={t.rewardBudgetUnits()} kind="number" />
        <PromotionField<AdminPromotionTerms> name={`rules.${index}.reward.delaySeconds`} label={t.delaySeconds()} kind="number" />
        <PromotionField<AdminPromotionTerms> name={`rules.${index}.reward.validitySeconds`} label={t.validitySeconds()} kind="number" />
      </div>
    </>}
    {rule.reward && <>
      <Form.Item label={t.finiteSchedule()}>
        <Switch aria-label={t.finiteSchedule()} checked={Boolean(rule.schedule)} onChange={(enabled) => setValue(`rules.${index}.schedule`, enabled ? { interval: "day", every: 1, occurrences: 7 } : undefined, { shouldDirty: true })} />
      </Form.Item>
      {rule.schedule && <div className="grid gap-4 md:grid-cols-2">
        <PromotionField<AdminPromotionTerms> name={`rules.${index}.schedule.interval`} label={t.interval()} kind="select" options={(["day", "week", "month", "year"] as const).map((value) => ({ value, label: t.format(`intervals.${value}`) }))} />
        <PromotionField<AdminPromotionTerms> name={`rules.${index}.schedule.every`} label={t.every()} kind="number" />
        <PromotionField<AdminPromotionTerms> name={`rules.${index}.schedule.occurrences`} label={t.occurrences()} kind="number" />
        <PromotionField<AdminPromotionTerms> name={`rules.${index}.schedule.endsAfterSeconds`} label={t.endsAfterSeconds()} kind="number" />
      </div>}
    </>}
    {rule.kind === "check_in" && <>
      <Form.Item label={t.checkInKind()}>
        <Select aria-label={t.checkInKind()} value={rule.checkIn?.kind} options={[{ value: "calendar_day", label: t.calendarDay() }, { value: "rolling", label: t.rolling() }]} onChange={(kind) => setValue(`rules.${index}.checkIn`, kind === "calendar_day" ? { kind, timeZone: "UTC" } : { kind: "rolling", intervalSeconds: 86400 }, { shouldDirty: true })} />
      </Form.Item>
      {rule.checkIn?.kind === "calendar_day" ? <PromotionField<AdminPromotionTerms> name={`rules.${index}.checkIn.timeZone`} label={t.timeZone()} maxLength={100} /> : <PromotionField<AdminPromotionTerms> name={`rules.${index}.checkIn.intervalSeconds`} label={t.intervalSeconds()} kind="number" />}
    </>}
    {rule.kind === "checkout_discount" && <CheckoutDiscountFields index={index} campaign={campaign} />}
    {rule.kind === "referral_payment" && <ReferralPaymentFields index={index} />}
  </>;
}

function ProductConditions({ index, canAdd }: { index: number; canAdd: boolean }) {
  const t = useMessages(clientPromotionAdminMessages);
  const { control, setValue } = useFormContext<AdminPromotionTerms>();
  const products = useFieldArray({ control, name: `rules.${index}.conditions.productRefs` });
  return <>
    {products.fields.map((product, productIndex) => <Space key={product.id} wrap>
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.conditions.productRefs.${productIndex}.id`} label={t.productId()} />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.conditions.productRefs.${productIndex}.revision`} label={t.productRevision()} kind="number" />
      <Button onClick={() => {
        products.remove(productIndex);
        if (products.fields.length === 1) {
          setValue(`rules.${index}.conditions.productRefs`, undefined, { shouldDirty: true });
        }
      }}>{t.remove()}</Button>
    </Space>)}
    {canAdd && <Button disabled={products.fields.length >= PROMOTION_MAX_PRODUCT_REFS} onClick={() => products.append({ id: "", revision: 1 })}>{t.addProduct()}</Button>}
  </>;
}

function CheckoutDiscountFields({ index, campaign }: { index: number; campaign: PromotionCampaign | null }) {
  const t = useMessages(clientPromotionAdminMessages);
  const { control, setValue, getValues } = useFormContext<AdminPromotionTerms>();
  const operationId = useWatch({ control, name: `rules.${index}.checkoutDiscount.resourceOperationId` });
  const ruleKey = useWatch({ control, name: `rules.${index}.key` });
  const [resources, setResources] = useState<DiscountResource[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const revision = (campaign?.activeRevision ?? 0) + 1;
  const revisionId = campaign ? checkoutDiscountRevisionId({ campaignId: campaign.campaignId, revision, ruleKey }) : null;
  const { message } = App.useApp();
  const list = useAction(listPromotionResourcesAction, {
    onSuccess: ({ data, input }) => {
      if (data) {
        setResources((current) => input.page?.cursor ? [...current, ...data.items] : data.items);
        setNextCursor(data.nextCursor);
      }
    },
    onError: ({ error }) => { void message.error(error.serverError?.message ?? t.failure()); },
  });
  const options = resources.filter((resource) => resource.desiredState === "enabled" && resource.revisionId === revisionId)
    .map((resource) => ({ value: resource.operationId, label: `${resource.operationId} / ${resource.providerObjectId} / ${resource.accountId} / ${resource.mode}` }));
  function bindResource(value: string) {
    setValue(`rules.${index}.checkoutDiscount`, {
      resourceOperationId: value,
      sessionGraceSeconds: getValues(`rules.${index}.checkoutDiscount.sessionGraceSeconds`) ?? CHECKOUT_SESSION_MIN_SECONDS,
    }, { shouldDirty: true });
  }
  return <>
    {!campaign && <Alert showIcon type="info" message={t.saveBeforeResource()} />}
    <CheckoutResourcePicker campaign={campaign} ruleKey={ruleKey} operationId={operationId} options={options} nextCursor={nextCursor} loading={list.isExecuting}
      onBind={bindResource} onLoad={() => list.execute({ status: "ready", page: { limit: 100 } })}
      onMore={() => list.execute({ status: "ready", page: { limit: 100, cursor: nextCursor ?? undefined } })} onCreate={() => setCreating(true)} />
    {operationId && <PromotionField<AdminPromotionTerms> name={`rules.${index}.checkoutDiscount.sessionGraceSeconds`} label={t.sessionGraceSeconds()} kind="number" />}
    <Drawer title={t.newResource()} open={creating} size="large" onClose={() => setCreating(false)} destroyOnHidden>
      {creating && campaign && <StripeResourceForm binding={{ campaignId: campaign.campaignId, revision, ruleKey }} onStored={(resource) => {
        if (resource.status === "ready" && resource.desiredState === "enabled" && resource.revisionId === revisionId) {
          setResources((current) => [resource, ...current.filter((item) => item.operationId !== resource.operationId)]);
          bindResource(resource.operationId);
        }
        setCreating(false);
      }} />}
    </Drawer>
  </>;
}

function CheckoutResourcePicker({ campaign, ruleKey, operationId, options, nextCursor, loading, onBind, onLoad, onMore, onCreate }: {
  campaign: PromotionCampaign | null; ruleKey: string; operationId?: string; options: Array<{ value: string; label: string }>;
  nextCursor: string | null; loading: boolean; onBind: (value: string) => void; onLoad: () => void; onMore: () => void; onCreate: () => void;
}) {
  const t = useMessages(clientPromotionAdminMessages);
  return <Form.Item label={t.resourceOperationId()}>
    <Space wrap>
      <Select aria-label={t.resourceOperationId()} value={operationId || undefined} showSearch optionFilterProp="label" options={options} onChange={onBind} />
      <Button disabled={!campaign || !ruleKey} loading={loading} onClick={onLoad}>{t.loadReadyResources()}</Button>
      {nextCursor && <Button loading={loading} onClick={onMore}>{t.loadMore()}</Button>}
      <Button disabled={!campaign || !ruleKey} onClick={onCreate}>{t.newResource()}</Button>
    </Space>
    </Form.Item>;
}

function newTerms(): AdminPromotionTerms {
  return { name: "", startsAt: Date.now(), endsAt: Date.now() + 86400000, limits: { campaignClaims: 100, userClaims: 1, userPeriodClaims: 1, budgetUnits: 100 }, rules: [newRule()] };
}

function newRule(): PromotionRule {
  return { key: "", kind: "onboarding", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: false, reward: newReward() };
}

function newReward(): PromotionRewardTerms {
  return { packageRef: { id: "", revision: 1 }, quantity: 1, budgetUnits: 1, delaySeconds: 0 };
}
