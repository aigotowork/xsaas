/** @aiPurpose Render the shared ban decision fields while RHF remains their sole state owner. */
"use client";
import { clientAdminUsersMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Checkbox, Form, Input } from "antd";
import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";

import { BAN_REASON_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";

interface BanDecisionFieldsProps<TValues extends FieldValues> {
  control: Control<TValues>;
  idPrefix: string;
  sendEmail: boolean;
  hasEmail: boolean;
  disabled: boolean;
  internalReasonPlaceholder: string;
  externalReasonPlaceholder: string;
  sendEmailLabel: string;
  sendEmailDescription: string;
}

/** @aiPurpose Keep staff-only reasons separate from customer notice text. @aiUsage Render inside the ban or unban native form; Form.Item provides presentation only. */
export function BanDecisionFields<TValues extends FieldValues>({
  control, idPrefix, sendEmail, hasEmail, disabled,
  internalReasonPlaceholder, externalReasonPlaceholder, sendEmailLabel, sendEmailDescription,
}: BanDecisionFieldsProps<TValues>) {
  const t = useMessages(clientAdminUsersMessages);
  const validation = useMessages(clientValidationMessages);
  return (
    <>
      <Controller control={control} name={"internalReason" as Path<TValues>} render={({ field, fieldState }) => (
        <Form.Item label={t.internalReason()} htmlFor={`${idPrefix}-internal-reason`} layout="vertical" required
          validateStatus={fieldState.error ? "error" : undefined}
          help={translateValidationKey(validation.format, fieldState.error?.message)} extra={t.internalReasonDescription()}>
          <Input.TextArea {...field} id={`${idPrefix}-internal-reason`} rows={2} maxLength={BAN_REASON_MAX_LENGTH}
            placeholder={internalReasonPlaceholder} disabled={disabled} aria-invalid={Boolean(fieldState.error)} />
        </Form.Item>
      )} />
      <Controller control={control} name={"sendEmail" as Path<TValues>} render={({ field, fieldState }) => (
        <Form.Item validateStatus={fieldState.error ? "error" : undefined}
          help={translateValidationKey(validation.format, fieldState.error?.message)}
          extra={hasEmail ? sendEmailDescription : t.noNoticeAddress()}>
          <Checkbox name={field.name} ref={field.ref} checked={field.value ?? true} disabled={disabled || !hasEmail}
            onBlur={field.onBlur} onChange={(event) => field.onChange(event.target.checked)}>{sendEmailLabel}</Checkbox>
        </Form.Item>
      )} />
      <Controller control={control} name={"externalReason" as Path<TValues>} render={({ field, fieldState }) => (
        <Form.Item label={t.externalReason()} htmlFor={`${idPrefix}-external-reason`} layout="vertical"
          validateStatus={fieldState.error ? "error" : undefined}
          help={translateValidationKey(validation.format, fieldState.error?.message)} extra={t.externalReasonDescription()}>
          <Input.TextArea {...field} id={`${idPrefix}-external-reason`} value={field.value ?? ""} rows={2}
            maxLength={BAN_REASON_MAX_LENGTH} disabled={disabled || !sendEmail || !hasEmail}
            placeholder={externalReasonPlaceholder} aria-invalid={Boolean(fieldState.error)} />
        </Form.Item>
      )} />
    </>
  );
}

