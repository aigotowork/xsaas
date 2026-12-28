/** @aiPurpose Record staff findings with a stable request identity and an explicit durable result. */
"use client";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientAdminBillingWorkbenchConsoleMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { App, Alert, Button, Form, Input, Select, Space } from "antd";
import { Controller, useForm, type UseFormReturn } from "react-hook-form";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useState } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { BILLING_REVIEW_RESULT_MAX_LENGTH, type BillingReviewCommand, type BillingReviewSubject } from "@xsaas/saas-server/modules/billing/queries/reviews/contracts.ts";
import { BAN_REASON_MAX_LENGTH, ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { billingReviewCommandSchema } from "@xsaas/saas-server/modules/billing/schemas/console/workbench.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { recordBillingReviewAction } from "@xsaas/app/generated/browser/admin-billing.ts";

/** @aiPurpose Submit the same validated decision on retry. @aiUsage Review detail; it never settles usage or initiates a cash refund. */
export function BillingReviewForm({
  subject,
  initialRequestKey,
}: {
  subject: BillingReviewSubject;
  initialRequestKey: string;
}) {
  const t = useMessages(clientAdminBillingWorkbenchConsoleMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const [submitted, setSubmitted] = useState<BillingReviewCommand | null>(null);
  const form = useForm<BillingReviewCommand>({
    resolver: zodResolver(billingReviewCommandSchema),
    defaultValues: {
      subject,
      requestKey: initialRequestKey,
      decision: "follow_up",
      reason: "",
      result: "",
    },
  });
  const action = useAction(recordBillingReviewAction, {
    onSuccess: () => {
      void message.success(t.reviewSaved());
      router.refresh();
    },
    onError: ({ error }) => {
      void message.error(error.serverError?.message ?? t.reviewFailure());
    },
  });
  const locked = submitted !== null;
  const disabled = action.isExecuting || locked;
  return (
    <Form
      method="post"
      layout="vertical"
      onFinish={form.handleSubmit((input) => {
        setSubmitted(input);
        action.execute(input);
      })}
    >
      <Alert
        type="info"
        showIcon
        message={t.reviewDescription()}
        description={t.lockedReview()}
      />
      <Form.Item label={t.requestKey()} htmlFor="billing-review-key">
        <Input
          id="billing-review-key"
          value={form.watch("requestKey")}
          readOnly
        />
      </Form.Item>
      <Form.Item
        label={t.decision()}
        htmlFor="billing-review-decision"
        required
      >
        <Controller
          control={form.control}
          name="decision"
          render={({ field }) => (
            <Select
              {...field}
              id="billing-review-decision"
              disabled={disabled}
              options={(["follow_up", "escalated", "checked"] as const).map(
                (value) => ({ value, label: t.format(value) }),
              )}
            />
          )}
        />
      </Form.Item>
      <ReviewTextField form={form} name="reason" label={t.reason()} disabled={disabled} rows={3} maxLength={BAN_REASON_MAX_LENGTH} />
      <ReviewTextField form={form} name="result" label={t.result()} disabled={disabled} rows={4} maxLength={BILLING_REVIEW_RESULT_MAX_LENGTH} />
      <ReviewLinkedActionFields form={form} disabled={disabled} />
      <Space wrap>
        <Button
          type="primary"
          htmlType={locked ? "button" : "submit"}
          loading={action.isExecuting}
          disabled={Boolean(action.result.data)}
          onClick={
            locked && submitted ? () => action.execute(submitted) : undefined
          }
        >
          {t.recordReview()}
        </Button>
        {locked && (
          <Button
            disabled={action.isExecuting}
            onClick={() => {
              form.reset({
                subject,
                requestKey: createRandomId(),
                decision: "follow_up",
                reason: "",
                result: "",
              });
              setSubmitted(null);
              action.reset();
            }}
          >
            {t.newReview()}
          </Button>
        )}
      </Space>
      {action.result.serverError && (
        <Alert
          type="error"
          showIcon
          message={action.result.serverError.message}
        />
      )}
      {action.result.data && (
        <Alert
          type="success"
          showIcon
          message={t.reviewReceipt()}
          description={`${action.result.data.id} · ${action.result.data.actorId} · ${new Date(action.result.data.createdAt).toISOString()}`}
        />
      )}
    </Form>
  );
}

function ReviewTextField({ form, name, label, disabled, rows, maxLength }: {
  form: UseFormReturn<BillingReviewCommand>; name: "reason" | "result"; label: string; disabled: boolean; rows: number; maxLength: number;
}) {
  const validation = useMessages(clientValidationMessages);
  const error = form.formState.errors[name];
  return <Form.Item label={label} htmlFor={`billing-review-${name}`} required
    validateStatus={error ? "error" : undefined}
    help={error ? translateValidationKey(validation.format, String(error.message)) : undefined}>
    <Controller control={form.control} name={name} render={({ field }) => (
      <Input.TextArea {...field} id={`billing-review-${name}`} rows={rows} maxLength={maxLength} disabled={disabled} />
    )} />
  </Form.Item>;
}

function ReviewLinkedActionFields({ form, disabled }: { form: UseFormReturn<BillingReviewCommand>; disabled: boolean }) {
  const t = useMessages(clientAdminBillingWorkbenchConsoleMessages);
  return <>
    <Form.Item
      label={t.linkedActionKind()}
      htmlFor="billing-review-action-kind"
    >
      <Select
        id="billing-review-action-kind"
        allowClear
        disabled={disabled}
        value={form.watch("linkedAction")?.kind}
        options={(["fulfillment_attempt", "billing_event"] as const).map(
          (value) => ({ value, label: t.format(value) }),
        )}
        onChange={(
          kind: "fulfillment_attempt" | "billing_event" | undefined,
        ) =>
          form.setValue(
            "linkedAction",
            kind
              ? { kind, id: form.getValues("linkedAction")?.id ?? "" }
              : undefined,
          )
        }
      />
    </Form.Item>
    {form.watch("linkedAction") && (
      <Form.Item
        label={t.linkedActionId()}
        htmlFor="billing-review-action-id"
        validateStatus={
          form.formState.errors.linkedAction ? "error" : undefined
        }
        help={
          form.formState.errors.linkedAction ? t.invalidLink() : undefined
        }
      >
        <Controller
          control={form.control}
          name="linkedAction.id"
          render={({ field }) => (
            <Input
              {...field}
              id="billing-review-action-id"
              maxLength={ID_MAX_LENGTH}
              disabled={disabled}
            />
          )}
        />
      </Form.Item>
    )}
  </>;
}
