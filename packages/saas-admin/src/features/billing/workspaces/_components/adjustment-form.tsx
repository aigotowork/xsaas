/** @aiPurpose Append reasoned credit corrections through the atomic ledger service. */
"use client";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientAdminBillingMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { Controller, FormProvider, useForm } from "react-hook-form";
import { useId } from "react";
import { Alert, App, Button, Card, Form, Input, Select } from "antd";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { BillingTarget, WalletDefinition } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { billingAdjustmentSchema, type BillingAdjustmentInput } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";
import { adjustBillingCreditsAction } from "@xsaas/app/generated/browser/admin-billing.ts";
import { CommandFields, BillingTargetField, BillingExpiryField } from "./command-fields";

/** @aiPurpose Record bounded, idempotent wallet adjustments. @aiUsage Staff workspace actions. */
export function AdjustmentForm({
  target,
  wallets,
  initialRequestKey,
}: {
  target: BillingTarget;
  wallets: WalletDefinition[];
  initialRequestKey: string;
}) {
  const t = useMessages(clientAdminBillingMessages);
  const validation = useMessages(clientValidationMessages);
  const { message } = App.useApp();
  const id = useId();
  const form = useForm<BillingAdjustmentInput>({
    resolver: zodResolver(billingAdjustmentSchema),
    defaultValues: {
      target,
      wallet: wallets[0]
        ? { id: wallets[0].id, revision: wallets[0].revision }
        : { id: "", revision: 1 },
      amount: 1,
      expiresAt: null,
      reason: "",
      requestKey: initialRequestKey,
    },
  });
  const action = useAction(adjustBillingCreditsAction, {
    onSuccess: () => {
      void message.success(t.success());
    },
    onError: ({ error }) => {
      void message.error(
        `${error.serverError?.code ?? ""}: ${error.serverError?.message || t.failure()}`,
      );
    },
  });
  if (wallets.length === 0) {
    return null;
  }
  return (
    <Card title={t.adjust()}>
      <p>{t.adjustHelp()}</p>
      <FormProvider {...form}>
        <form aria-label={t.adjust()} method="post" className="flex flex-col gap-4" onSubmit={form.handleSubmit((input) => action.execute(input))}>
          <Form component={false} layout="vertical">
            <Controller control={form.control} name="wallet" render={({ field, fieldState }) => (
              <Form.Item label={t.wallet()} htmlFor={`${id}-wallet`} required validateStatus={fieldState.invalid ? "error" : undefined} help={translateValidationKey(validation.format, fieldState.error?.message)}>
                <Select showSearch optionFilterProp="label" id={`${id}-wallet`} aria-label={t.wallet()} className="w-full" onBlur={field.onBlur} ref={field.ref} disabled={action.isExecuting} value={`${field.value.id}@${field.value.revision}`}
                  onChange={(value) => {
                    const wallet = wallets.find((item) => `${item.id}@${item.revision}` === value);
                    if (wallet) {
                      field.onChange({ id: wallet.id, revision: wallet.revision });
                    }
                  }}
                  options={wallets.map((wallet) => ({ value: `${wallet.id}@${wallet.revision}`, label: `${wallet.name} · ${wallet.id}@${wallet.revision} (${wallet.unit.id})` }))} />
              </Form.Item>
            )} />
            <BillingTargetField disabled={action.isExecuting} />
            <Controller control={form.control} name="amount" render={({ field, fieldState }) => (
              <Form.Item label={t.amount()} htmlFor={`${id}-amount`} required validateStatus={fieldState.invalid ? "error" : undefined} help={translateValidationKey(validation.format, fieldState.error?.message)}>
                <Input {...field} id={`${id}-amount`} type="number" step="1" disabled={action.isExecuting} onChange={(event) => field.onChange(event.target.valueAsNumber)} aria-invalid={fieldState.invalid} />
              </Form.Item>
            )} />
            <BillingExpiryField disabled={action.isExecuting} />
            <CommandFields disabled={action.isExecuting} onNew={() => {
              form.setValue("requestKey", createRandomId());
              action.reset();
            }} />
          </Form>
          <Button type="primary" htmlType="submit" loading={action.isExecuting}>{t.adjust()}</Button>
          {action.result.serverError && <Alert type="error" showIcon message={action.result.serverError.message} />}
          {action.result.data && <pre className="overflow-auto rounded-md bg-muted p-3 text-xs" role="status">{JSON.stringify(action.result.data, null, 2)}</pre>}
        </form>
      </FormProvider>
    </Card>
  );
}
