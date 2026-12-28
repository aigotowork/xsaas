/** @aiPurpose Take a fixed package from preview to an idempotent durable fulfillment result. */
"use client";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientAdminBillingMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useEffect, useId, useState } from "react";
import { Controller, FormProvider, useForm, useFormContext } from "react-hook-form";
import { Alert, App, Button, Card, Form, Input, Select } from "antd";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { BillingTarget, PackageDefinition } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { GrantPreview } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import { billingRecordHref } from "@xsaas/saas-server/modules/administration/billing/history.ts";
import { billingGrantSchema, type BillingGrantInput } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";
import { executeBillingGrantAction, previewBillingGrantAction } from "@xsaas/app/generated/browser/admin-billing.ts";
import { CommandFields, BillingTargetField, BillingExpiryField, utcDateInput, readUtcDate } from "./command-fields";

/**
 * @aiPurpose Review exact grant effects and execute those same inputs.
 * @aiUsage Provide fixed catalog choices and a server-created initial request key/date.
 * @aiBehavior Any form edit invalidates preview; uncertain responses retain the original key.
 */
export function GrantForm({
  target,
  packages,
  initialRequestKey,
  now,
}: {
  target: BillingTarget;
  packages: PackageDefinition[];
  initialRequestKey: string;
  now: number;
}) {
  const t = useMessages(clientAdminBillingMessages);
  const { message } = App.useApp();
  const id = useId();
  const [preview, setPreview] = useState<{
    input: BillingGrantInput;
    result: GrantPreview;
  } | null>(null);
  const form = useForm<BillingGrantInput>({
    resolver: zodResolver(billingGrantSchema),
    defaultValues: {
      target,
      packageRef: packages[0]
        ? { id: packages[0].id, revision: packages[0].revision }
        : { id: "", revision: 1 },
      startsAt: now,
      expiresAt: null,
      reason: "",
      requestKey: initialRequestKey,
    },
  });
  useEffect(() => {
    const subscription = form.watch(() => setPreview(null));
    return () => subscription.unsubscribe();
  }, [form]);
  const storageKey = grantDraftStorageKey(target);
  useEffect(() => {
    const stored = sessionStorage.getItem(storageKey);
    if (!stored) {
      return;
    }
    try {
      const result = billingGrantSchema.safeParse(JSON.parse(stored));
      if (
        result.success &&
        result.data.target.workspaceId === target.workspaceId
      ) {
        form.reset(result.data);
      }
    } catch {
      sessionStorage.removeItem(storageKey);
    }
  }, [form, storageKey, target.workspaceId]);
  const execute = useAction(executeBillingGrantAction, {
    onSuccess: () => {
      void message.success(t.success());
    },
    onError: ({ error }) => {
      void message.error(error.serverError?.message || t.failure());
    },
  });
  const quote = useAction(previewBillingGrantAction, {
    onSuccess: ({ data, input }) => {
      if (data) {
        setPreview({ input, result: data });
      }
    },
    onError: ({ error }) => {
      void message.error(error.serverError?.message || t.failure());
    },
  });
  const pending = quote.isExecuting || execute.isExecuting;
  function newOperation() {
    form.setValue("requestKey", createRandomId());
    setPreview(null);
    execute.reset();
    quote.reset();
    sessionStorage.removeItem(storageKey);
  }
  return (
    <Card title={t.grant()}>
      <div className="flex flex-col gap-4">
        <p>{t.previewHelp()}</p>
        {packages.length === 0 ? <p>{t.noPackages()}</p> : (
          <FormProvider {...form}>
            <form aria-label={t.grant()} method="post" className="flex flex-col gap-4"
              onSubmit={form.handleSubmit((input) => {
                sessionStorage.setItem(storageKey, JSON.stringify(input));
                setPreview(null);
                quote.execute(input);
              })}>
              <GrantCommandFields packages={packages} pending={pending} id={id} onNew={newOperation} />
              <Button type="primary" htmlType="submit" loading={quote.isExecuting} disabled={pending}>{t.preview()}</Button>
            </form>
          </FormProvider>
        )}
        {quote.result.serverError && <Alert type="error" showIcon message={quote.result.serverError.message} />}
        {preview && (
          <div className="flex flex-col gap-3">
            <h3 className="font-medium">{t.preview()}</h3>
            <pre className="max-h-80 overflow-auto rounded-md bg-muted p-3 text-xs" tabIndex={0}>{JSON.stringify(preview.result.effects, null, 2)}</pre>
            <Button type="primary" loading={execute.isExecuting} disabled={pending} onClick={() => execute.execute(preview.input)}>{t.executeGrant()}</Button>
          </div>
        )}
        {execute.result.serverError && <Alert type="error" showIcon message={execute.result.serverError.message} />}
        {execute.result.data && (
          <div className="flex flex-col gap-2" role="status">
            <h3 className="font-medium">{t.result()}</h3>
            {execute.result.data.fulfillments.map((item) => (
              <Link key={item.id} href={billingRecordHref({ workspaceId: target.workspaceId, kind: "fulfillments", id: item.id })}>{item.id} · {t.format(item.status)}</Link>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

function GrantCommandFields({ packages, pending, id, onNew }: {
  packages: PackageDefinition[]; pending: boolean; id: string; onNew: () => void;
}) {
  const t = useMessages(clientAdminBillingMessages);
  const validation = useMessages(clientValidationMessages);
  const form = useFormContext<BillingGrantInput>();
  return (
    <Form component={false} layout="vertical">
      <Controller control={form.control} name="packageRef" render={({ field, fieldState }) => (
        <Form.Item label={t.package()} htmlFor={`${id}-package`} required validateStatus={fieldState.invalid ? "error" : undefined} help={translateValidationKey(validation.format, fieldState.error?.message)}>
          <Select showSearch optionFilterProp="label" id={`${id}-package`} aria-label={t.package()} className="w-full" disabled={pending} onBlur={field.onBlur} ref={field.ref}
            value={`${field.value.id}@${field.value.revision}`}
            onChange={(value) => {
              const item = packages.find((entry) => `${entry.id}@${entry.revision}` === value);
              if (item) {
                field.onChange({ id: item.id, revision: item.revision });
              }
            }}
            options={packages.map((item) => ({ value: `${item.id}@${item.revision}`, label: `${item.name} · ${item.id}@${item.revision}` }))} />
        </Form.Item>
      )} />
      <BillingTargetField disabled={pending} />
      <Controller control={form.control} name="startsAt" render={({ field, fieldState }) => (
        <Form.Item label={t.startsAt()} htmlFor={`${id}-starts`} required validateStatus={fieldState.invalid ? "error" : undefined} help={translateValidationKey(validation.format, fieldState.error?.message)}>
          <Input id={`${id}-starts`} type="datetime-local" name={field.name} onBlur={field.onBlur} ref={field.ref} disabled={pending} value={utcDateInput(field.value)} onChange={(event) => field.onChange(readUtcDate(event.target.value))} aria-invalid={fieldState.invalid} />
        </Form.Item>
      )} />
      <BillingExpiryField disabled={pending} />
      <CommandFields onNew={onNew} disabled={pending} />
    </Form>
  );
}

function grantDraftStorageKey(target: BillingTarget): string {
  return `billing-admin-grant:${target.workspaceId}:${target.resource?.kind ?? ""}:${target.resource?.id ?? ""}`;
}
