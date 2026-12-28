/** @aiPurpose Render configuration-driven CMS fields through Ant Design with React Hook Form ownership. */
"use client";
import { clientAdminCmsLabelsMessages, clientAdminCmsMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { localizedCmsLabel } from "@xsaas/saas-server/modules/cms/configuration/localized-label.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

import { Controller, useFormContext } from "react-hook-form";
import { Form, Input, InputNumber, Select, Switch } from "antd";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import type { CmsEntryFormInput } from "@xsaas/saas-server/modules/cms/schemas/entry.schema.ts";
import type { FieldConfig } from "@xsaas/saas-server/modules/cms/configuration/zod-to-field-config.ts";

/** @aiPurpose Render configuration-driven CMS fields through Ant Design with React Hook Form ownership. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CmsDynamicField({ field }: CmsDynamicFieldProps) {
  const t = useMessages(clientAdminCmsMessages);
  const labelsT = useMessages(clientAdminCmsLabelsMessages);
  const form = useFormContext<CmsEntryFormInput>();
  const validationT = useMessages(clientValidationMessages);
  const fieldLabel = localizedCmsLabel({ label: field.label, translate: labelsT.format });
  const description = field.description
    ? localizedCmsLabel({ label: field.description, translate: labelsT.format })
    : undefined;
  const placeholder = field.placeholder
    ? localizedCmsLabel({ label: field.placeholder, translate: labelsT.format })
    : t.enterField( { name: fieldLabel.toLowerCase() });

  function renderFieldInput(fieldProps: { onChange: (value: unknown) => void; value: unknown }) {
    switch (field.type) {
      case "string":
        return (
          <Input
            id={`entry-custom-${field.name}`}
            placeholder={placeholder}
            value={(fieldProps.value as string) || ""}
            onChange={(e) => fieldProps.onChange(e.target.value)}
            minLength={field.validation?.minLength}
            maxLength={field.validation?.maxLength}
            pattern={field.validation?.pattern}
          />
        );

      case "textarea":
        return (
          <Input.TextArea
            id={`entry-custom-${field.name}`}
            placeholder={placeholder}
            value={(fieldProps.value as string) || ""}
            onChange={(e) => fieldProps.onChange(e.target.value)}
            minLength={field.validation?.minLength}
            maxLength={field.validation?.maxLength}
            rows={4}
          />
        );

      case "number":
        return (
          <InputNumber
            id={`entry-custom-${field.name}`}
            placeholder={placeholder}
            value={typeof fieldProps.value === "number" ? fieldProps.value : fieldProps.value === "" || fieldProps.value === null || fieldProps.value === undefined ? null : Number(fieldProps.value)}
            onChange={(value) => fieldProps.onChange(value ?? "")}
            min={field.validation?.min}
            max={field.validation?.max}
            style={{ width: "100%" }}
          />
        );

      case "date":
        return (
          <Input
            id={`entry-custom-${field.name}`}
            type="date"
            value={fieldProps.value ? new Date(fieldProps.value as string).toISOString().split("T")[0] : ""}
            onChange={(e) => fieldProps.onChange(e.target.value)}
          />
        );

      case "boolean":
        return (
          <Switch id={`entry-custom-${field.name}`} aria-label={fieldLabel} checked={Boolean(fieldProps.value)} onChange={fieldProps.onChange} />
        );

      case "select":
        return (
          <Select<string>
            id={`entry-custom-${field.name}`}
            value={(fieldProps.value as string) || undefined}
            placeholder={t.selectField( { name: fieldLabel.toLowerCase() })}
            onChange={fieldProps.onChange}
            options={field.options?.map((option) => ({ value: option.value, label: localizedCmsLabel({ label: option.label, translate: labelsT.format }) }))}
          />
        );

      default:
        return (
          <Input
            id={`entry-custom-${field.name}`}
            placeholder={placeholder}
            value={(fieldProps.value as string) || ""}
            onChange={(e) => fieldProps.onChange(e.target.value)}
          />
        );
    }
  }

  return (
    <Controller control={form.control} name={`fields.${field.name}`} render={({ field: fieldProps, fieldState }) => (
      <Form.Item label={fieldLabel} required={field.required} htmlFor={`entry-custom-${field.name}`} extra={description}
        validateStatus={fieldState.error ? "error" : undefined} help={translateValidationKey(validationT.format, fieldState.error?.message)}>
        {renderFieldInput(fieldProps)}
      </Form.Item>
    )} />
  );
}

interface CmsDynamicFieldProps {
  field: FieldConfig;
}
