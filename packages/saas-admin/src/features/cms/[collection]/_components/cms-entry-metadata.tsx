/** @aiPurpose Own the disclosed CMS metadata and custom-field section of the entry form. */
"use client";

import { useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { Button, Collapse, Form, Input, Tooltip } from "antd";
import { GenerateIcon as WandSparkles } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminCmsMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { CMS_SEO_DESCRIPTION_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import type { FieldConfig } from "@xsaas/saas-server/modules/cms/configuration/zod-to-field-config.ts";
import type { CmsEntryFormInput } from "@xsaas/saas-server/modules/cms/schemas/entry.schema.ts";
import { CmsDynamicField } from "./cms-dynamic-field";

/** @aiPurpose Edit auxiliary entry fields without displacing the writing canvas. @aiUsage Render inside the entry RHF provider and supply mutation state and SEO callbacks. */
export function CmsEntryMetadata({ customFields, navigationKey, disabled, canGenerateSeo, isGeneratingSeo, onSlugChange, onGenerateSeo }: CmsEntryMetadataProps) {
  const t = useMessages(clientAdminCmsMessages);
  const validationT = useMessages(clientValidationMessages);
  const form = useFormContext<CmsEntryFormInput>();
  const [openSections, setOpenSections] = useState<string[]>([]);
  const { errors } = form.formState;
  const activeSections = new Set(openSections);
  if (errors.slug || errors.seoDescription) {
    activeSections.add("metadata");
  }
  if (errors.fields) {
    activeSections.add("fields");
  }

  return (
    <Collapse activeKey={[...activeSections]} onChange={setOpenSections} items={[
      {
        key: "metadata", label: t.basicInformation(), forceRender: true,
        children: <>
          <Controller control={form.control} name="slug" render={({ field, fieldState }) => (
            <Form.Item label={navigationKey ? t.entrySlugRequired() : t.urlSlugRequired()} htmlFor="entry-slug" validateStatus={fieldState.error ? "error" : undefined} help={translateValidationKey(validationT.format, fieldState.error?.message)} extra={navigationKey ? t.entrySlugHelp.rich( { navigation: (chunks) => <Link className="cms-entry-form-help-link" href={`/admin/cms/navigation/${navigationKey}`} target="_blank" rel="noopener noreferrer">{chunks}</Link> }) : t.urlSlugHelp()}>
              <Input {...field} aria-required id="entry-slug" placeholder={t.urlSlugPlaceholder()} onChange={(event) => { field.onChange(event); onSlugChange(event.target.value); }} />
            </Form.Item>
          )} />
          <Controller control={form.control} name="seoDescription" render={({ field, fieldState }) => (
            <Form.Item label={t.seoDescription()} htmlFor="entry-seo" validateStatus={fieldState.error ? "error" : undefined} help={translateValidationKey(validationT.format, fieldState.error?.message)} extra={t.seoHelp( { max: CMS_SEO_DESCRIPTION_MAX_LENGTH })}>
              <Input.TextArea {...field} id="entry-seo" placeholder={t.seoPlaceholder( { max: CMS_SEO_DESCRIPTION_MAX_LENGTH })} maxLength={CMS_SEO_DESCRIPTION_MAX_LENGTH} rows={3} />
              <Tooltip title={t.seoAiTooltip()}>
                <Button type="text" className="cms-entry-form-action" classNames={{ icon: "cms-entry-form-action-icon" }} icon={<WandSparkles size={16} />} aria-label={t.seoAiTooltip()} onClick={onGenerateSeo} loading={isGeneratingSeo} disabled={disabled || !canGenerateSeo}>
                  <span className="cms-entry-form-action-label">{t.seoAiTooltip()}</span>
                </Button>
              </Tooltip>
            </Form.Item>
          )} />
        </>,
      },
      ...(customFields.length > 0 ? [{
        key: "fields", label: t.customFields(), forceRender: true,
        children: customFields.map((field) => <CmsDynamicField key={field.name} field={field} />),
      }] : []),
    ]} />
  );
}

interface CmsEntryMetadataProps {
  customFields: FieldConfig[];
  navigationKey: string | null;
  disabled: boolean;
  canGenerateSeo: boolean;
  isGeneratingSeo: boolean;
  onSlugChange: (value: string) => void;
  onGenerateSeo: () => void;
}
