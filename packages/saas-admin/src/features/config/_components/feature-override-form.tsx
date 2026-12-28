/** @aiPurpose Edit a switch through native Ant Design forms while retaining conflict recovery semantics. */
"use client";
import { clientAdminConfigswitchesMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, App, Button, Flex, Form, Input, Radio } from "antd";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";

import { FEATURE_OVERRIDE_REASON_MAX_LENGTH, type RuntimeFeatureState } from "@xsaas/app/config/features/contracts.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { featureOverrideSchema, type FeatureOverrideInput } from "@xsaas/saas-server/contracts/schemas/feature-override.schema.ts";

import { updateFeatureOverrideAction } from "@xsaas/app/generated/browser/administration.ts";

/** @aiPurpose Save an explicit inherit/on/off choice with a required reason. @aiUsage Key by persisted revision so a successful refresh adopts current state. */
export function FeatureOverrideForm({ feature }: { feature: RuntimeFeatureState }) {
  const t = useMessages(clientAdminConfigswitchesMessages);
  const tValidation = useMessages(clientValidationMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const form = useForm<FeatureOverrideInput>({
    resolver: zodResolver(featureOverrideSchema),
    defaultValues: { key: feature.key, expectedRevision: feature.revision, value: feature.overrideValue, reason: "" },
  });
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const { execute, isPending } = useAction(updateFeatureOverrideAction, {
    onSuccess: () => {
      form.resetField("reason");
      setFeedback({ text: t.saved(), type: "success" });
      setNeedsRefresh(true);
      void message.success(t.saved());
      startRefresh(() => router.refresh());
    },
    onError: ({ error }) => {
      const text = error.serverError?.message ?? t.unknownResult();
      setFeedback({ text, type: "error" });
      setNeedsRefresh(true);
      void message.error(text);
    },
  });
  const pending = isPending || refreshing;

  return (
    <form method="post" aria-label={`${t.edit()}: ${t.format(`features.${feature.key}.title`)}`} noValidate onSubmit={form.handleSubmit((values) => execute(values))}>
      <Form component={false} layout="vertical" disabled={pending}>
        <Controller control={form.control} name="value" render={({ field }) => <Form.Item label={t.choice()} htmlFor={`feature-${feature.key}_value`}>
          <Radio.Group name={`feature-${feature.key}-choice`} id={`feature-${feature.key}_value`}
            value={field.value === null ? "inherit" : field.value} onBlur={field.onBlur}
            onChange={(event) => field.onChange(event.target.value === "inherit" ? null : event.target.value)}>
            <Flex wrap gap="small">
              <Radio value="inherit">{t.inherit()}</Radio>
              <Radio value={true}>{t.on()}</Radio>
              <Radio value={false}>{t.off()}</Radio>
            </Flex>
          </Radio.Group>
        </Form.Item>} />
        <Controller control={form.control} name="reason" render={({ field, fieldState }) => <Form.Item
          label={t.reason()} htmlFor={`feature-${feature.key}_reason`} required
          validateStatus={fieldState.invalid ? "error" : undefined}
          help={<span id={`feature-${feature.key}_reason-error`}>{translateValidationKey(tValidation.format, fieldState.error?.message)}</span>}>
          <Input.TextArea {...field} id={`feature-${feature.key}_reason`} aria-required="true" aria-invalid={fieldState.invalid}
            aria-describedby={`feature-${feature.key}_reason-error`} maxLength={FEATURE_OVERRIDE_REASON_MAX_LENGTH} rows={3} showCount />
        </Form.Item>} />
        <Flex vertical gap="middle">
          {feedback && <Alert type={feedback.type} showIcon message={feedback.text} role="status" />}
          <Flex wrap gap="small">
            <Button type="primary" htmlType="submit" aria-label={t.format(pending ? "saving" : "save")} loading={pending} disabled={pending || needsRefresh}>{t.format(pending ? "saving" : "save")}</Button>
            <Button htmlType="button" disabled={pending} onClick={() => {
              startRefresh(() => router.refresh());
              setNeedsRefresh(false);
              setFeedback(null);
            }}>{t.refresh()}</Button>
          </Flex>
        </Flex>
      </Form>
    </form>
  );
}

