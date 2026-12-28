/** @aiPurpose Configure first-payment rewards with explicit cash units, fixed packages or bounded ratios. */
"use client";
import { clientPromotionAdminMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { Button, Divider, Form, Select, Space } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { AdminPromotionTerms } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";
import { MAX_REFERRAL_PAYMENT_PRODUCTS } from "@xsaas/saas-server/modules/promotion/referral-payments/policy.ts";
import { PromotionField } from "./fields";

/** @aiPurpose Edit frozen first-N-payment terms using the native rule vocabulary. @aiUsage Only under a referral_payment campaign rule; amounts are minor currency units and integer reward quantities. */
export function ReferralPaymentFields({ index }: { index: number }) {
  const t = useMessages(clientPromotionAdminMessages);
  const { control, setValue } = useFormContext<AdminPromotionTerms>();
  const rule = useWatch({ control, name: `rules.${index}.referralPayment` });
  const products = useFieldArray({ control, name: `rules.${index}.referralPayment.productRefs` });
  if (!rule) {
    return null;
  }
  return <>
    <Divider>{t.kinds.referral_payment()}</Divider>
    <div className="grid gap-4 md:grid-cols-2">
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.firstPayments`} label={t.firstPayments()} kind="number" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.waitingSeconds`} label={t.waitingSeconds()} kind="number" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.paymentWindowSeconds`} label={t.paymentWindowSeconds()} kind="number" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.combinesWithDiscount`} label={t.combinesWithDiscount()} kind="boolean" />
    </div>
    {products.fields.map((product, productIndex) => <Space key={product.id} wrap>
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.productRefs.${productIndex}.id`} label={t.productId()} />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.productRefs.${productIndex}.revision`} label={t.productRevision()} kind="number" />
      <Button disabled={products.fields.length === 1} onClick={() => products.remove(productIndex)}>{t.remove()}</Button>
    </Space>)}
    <Button disabled={products.fields.length >= MAX_REFERRAL_PAYMENT_PRODUCTS} onClick={() => products.append({ id: "", revision: 1 })}>{t.addProduct()}</Button>
    <Form.Item label={t.reward()}><Select aria-label={t.reward()} value={rule.reward.kind} options={[{ value: "fixed_package", label: t.fixedPackage() }, { value: "amount_ratio", label: t.amountRatio() }]} onChange={(kind) => setValue(`rules.${index}.referralPayment.reward`, kind === "fixed_package" ? { kind, terms: { packageRef: { id: "", revision: 1 }, quantity: 1, budgetUnits: 1, delaySeconds: 0 } } : { kind: "amount_ratio", packageRef: { id: "", revision: 1 }, currency: "usd", quantityNumerator: 1, minorDenominator: 1, maximumQuantity: 100, budgetUnitsPerQuantity: 1 }, { shouldDirty: true })} /></Form.Item>
    {rule.reward.kind === "fixed_package" ? <div className="grid gap-4 md:grid-cols-2">
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.terms.packageRef.id`} label={t.packageId()} />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.terms.packageRef.revision`} label={t.packageRevision()} kind="number" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.terms.quantity`} label={t.quantity()} kind="number" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.terms.budgetUnits`} label={t.rewardBudgetUnits()} kind="number" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.terms.delaySeconds`} label={t.delaySeconds()} kind="number" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.terms.validitySeconds`} label={t.validitySeconds()} kind="number" />
    </div> : <div className="grid gap-4 md:grid-cols-2">
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.packageRef.id`} label={t.packageId()} />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.packageRef.revision`} label={t.packageRevision()} kind="number" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.currency`} label={t.currency()} maxLength={3} />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.quantityNumerator`} label={t.quantityNumerator()} kind="number" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.minorDenominator`} label={t.minorDenominator()} kind="number" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.maximumQuantity`} label={t.maximumQuantity()} kind="number" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.budgetUnitsPerQuantity`} label={t.budgetUnitsPerQuantity()} kind="number" />
      <PromotionField<AdminPromotionTerms> name={`rules.${index}.referralPayment.reward.validitySeconds`} label={t.validitySeconds()} kind="number" />
    </div>}
  </>;
}
