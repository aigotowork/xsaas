/** @aiPurpose Preserve the exact recovery request across duplicate submits, lost replies and page reloads. */
"use client";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useEffect, useState } from "react";
import { App, Alert, Button, Form, Input, Space, Typography } from "antd";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, type UseFormReturn } from "react-hook-form";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { BAN_REASON_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import type { Fulfillment } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import { canRetryFulfillment } from "@xsaas/saas-server/modules/billing/commerce/fulfillment-summary.ts";
import { billingRetrySchema, type BillingRetryInput } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";
import { retryCommerceFulfillmentAction } from "@xsaas/app/generated/browser/admin-billing.ts";
import { CommerceStatus } from "./common";

/** @aiPurpose Confirm a reason and retry only this original fulfillment; uncertain responses keep a frozen payload. @aiUsage Native canRetryFulfillment must permit the surrounding detail action. */
export function CommerceRetryForm({ workspaceId, fulfillmentId, actorId, initialRequestKey }: {
  workspaceId: string; fulfillmentId: string; actorId: string; initialRequestKey: string;
}) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const [ready, setReady] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const storageKey = `billing:fulfillment-retry:${actorId}:${workspaceId}:${fulfillmentId}`;
  const form = useForm<BillingRetryInput>({ resolver: zodResolver(billingRetrySchema), defaultValues: { workspaceId, fulfillmentId, reason: "", requestKey: initialRequestKey } });
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(storageKey);
      if (stored) {
        const result = billingRetrySchema.safeParse(JSON.parse(stored));
        if (result.success && result.data.workspaceId === workspaceId && result.data.fulfillmentId === fulfillmentId) {
          form.reset(result.data);
          setSubmitted(true);
        }
      }
    } catch {
      setStorageUnavailable(true);
    }
    setReady(true);
  }, [storageKey, workspaceId, fulfillmentId, form]);
  const action = useAction(retryCommerceFulfillmentAction, {
    onSuccess: () => {
      void message.success(t.recoveryRecorded());
      router.refresh();
    },
    onError: ({ error }) => {
      void message.error(error.serverError?.message ?? t.recoveryUnknown());
    },
  });
  const result = action.result.data;
  const submitLabel = t.format(submitted ? "replayRequest" : "retry");
  return <form method="post" aria-label={t.retry()} className="flex flex-col gap-4" onSubmit={form.handleSubmit((input) => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(input));
    } catch {
      setStorageUnavailable(true);
    }
    setSubmitted(true);
    action.execute(input);
  })}>
    <Alert type="info" showIcon message={t.retryHelp()} />
    {storageUnavailable && <Alert type="warning" message={t.storageUnavailable()} />}
    <Form component={false} layout="vertical">
      <RetryReasonField form={form} disabled={!ready || submitted || action.isExecuting} />
      <Form.Item label={t.requestKey()} htmlFor="commerce-retry-key"><Input id="commerce-retry-key" value={form.watch("requestKey")} readOnly /></Form.Item>
    </Form>
    <RetryFeedback serverError={action.result.serverError} submitted={submitted} result={result} />
    <Space wrap>
      <Button type="primary" htmlType="submit" aria-label={submitLabel} aria-busy={action.isExecuting} loading={action.isExecuting} disabled={!ready || action.isExecuting || Boolean(result)}>{submitLabel}</Button>
      {result && canRetryFulfillment(result) && <Button htmlType="button" onClick={() => {
        try {
          sessionStorage.removeItem(storageKey);
        } catch {
          setStorageUnavailable(true);
        }
        form.setValue("requestKey", createRandomId());
        setSubmitted(false);
        action.reset();
      }}>{t.newAttempt()}</Button>}
    </Space>
  </form>;
}

function RetryReasonField({ form, disabled }: { form: UseFormReturn<BillingRetryInput>; disabled: boolean }) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  return (
    <Controller name="reason" control={form.control} render={({ field, fieldState }) => <Form.Item label={t.reason()} htmlFor="commerce-retry-reason" validateStatus={fieldState.invalid ? "error" : undefined} help={fieldState.invalid ? t.reasonRequired() : undefined} required>
      <Input.TextArea id="commerce-retry-reason" value={field.value} onChange={field.onChange} onBlur={field.onBlur} name={field.name} disabled={disabled} maxLength={BAN_REASON_MAX_LENGTH} rows={3} aria-invalid={fieldState.invalid} />
    </Form.Item>} />
  );
}

function RetryFeedback({ serverError, submitted, result }: {
  serverError: { message: string } | undefined; submitted: boolean; result: Fulfillment | undefined;
}) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  return <>
    {serverError && <Alert type="error" showIcon message={serverError.message} />}
    {submitted && !result && <Alert type="warning" showIcon message={t.recoveryUnknown()} />}
    {result && <div role="status" className="flex flex-col gap-2"><Typography.Text>{t.originalResult( { id: result.id })}</Typography.Text><CommerceStatus value={result.status} /><Typography.Text code>{result.code ?? "—"}</Typography.Text><Typography.Text>{t.grantResult( { id: result.grantId ?? "—" })}</Typography.Text></div>}
  </>;
}
