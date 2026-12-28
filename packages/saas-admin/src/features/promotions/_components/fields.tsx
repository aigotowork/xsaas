/** @aiPurpose Bind typed Promotion controls to shared schema validation and localized Ant Design feedback. */
"use client";
import { clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useId } from "react";
import { Controller, useFormContext, type ControllerRenderProps, type FieldPath, type FieldValues } from "react-hook-form";
import { Form, Input, InputNumber, Select, Switch } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { promotionUtcInputValue } from "@xsaas/saas-server/modules/administration/promotion/forms.ts";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";

/** @aiPurpose Render a bounded schema-backed form leaf. @aiUsage Within FormProvider and an AntD layout-only Form; UTC controls store milliseconds. */
export function PromotionField<T extends FieldValues>({ name, label, kind = "text", options, maxLength = ID_MAX_LENGTH, disabled, nullable = false }: {
  name: FieldPath<T>;
  label: string;
  kind?: "text" | "number" | "utc" | "boolean" | "select";
  options?: Array<{ value: string; label: string }>;
  maxLength?: number;
  disabled?: boolean;
  nullable?: boolean;
}) {
  const { control } = useFormContext<T>();
  const validation = useMessages(clientValidationMessages);
  const id = useId();
  return <Controller control={control} name={name} render={({ field, fieldState }) => <Form.Item label={label} htmlFor={id} validateStatus={fieldState.invalid ? "error" : undefined} help={fieldState.invalid ? <span id={`${id}-error`}>{translateValidationKey(validation.format, fieldState.error?.message)}</span> : undefined}>
    <PromotionInput field={field} id={id} invalid={fieldState.invalid} kind={kind} options={options} maxLength={maxLength} disabled={disabled} nullable={nullable} />
  </Form.Item>} />;
}

function PromotionInput<T extends FieldValues>({ field, id, invalid, kind, options, maxLength, disabled, nullable }: PromotionInputProps<T>) {
  const accessibility = { id, "aria-invalid": invalid, "aria-describedby": invalid ? `${id}-error` : undefined };
  switch (kind) {
    case "boolean":
      return <Switch {...accessibility} checked={Boolean(field.value)} onChange={field.onChange} disabled={disabled} />;
    case "number":
      return <InputNumber {...accessibility} value={typeof field.value === "number" ? field.value : undefined} onChange={(value) => field.onChange(value ?? (nullable ? null : undefined))} onBlur={field.onBlur} ref={field.ref} min={0} max={Number.MAX_SAFE_INTEGER} precision={0} disabled={disabled} />;
    case "utc":
      return <Input {...accessibility} type="datetime-local" step="0.001" value={promotionUtcInputValue(field.value)} onChange={(event) => field.onChange(event.target.value ? Date.parse(`${event.target.value}Z`) : nullable ? null : undefined)} onBlur={field.onBlur} ref={field.ref} disabled={disabled} />;
    case "select":
      return <Select {...accessibility} value={typeof field.value === "string" ? field.value : undefined} options={options} onChange={field.onChange} onBlur={field.onBlur} disabled={disabled} />;
    default:
      return <Input {...field} {...accessibility} value={typeof field.value === "string" ? field.value : ""} onChange={(event) => field.onChange(event.target.value || (nullable ? null : undefined))} maxLength={maxLength} disabled={disabled} />;
  }
}

interface PromotionInputProps<T extends FieldValues> {
  field: ControllerRenderProps<T>;
  id: string;
  invalid: boolean;
  kind: "text" | "number" | "utc" | "boolean" | "select";
  options?: Array<{ value: string; label: string }>;
  maxLength: number;
  disabled?: boolean;
  nullable: boolean;
}
