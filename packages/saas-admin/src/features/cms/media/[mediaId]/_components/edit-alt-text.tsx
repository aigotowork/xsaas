/** @aiPurpose Edit media alt text with shared validation and retained action failures. */
"use client";
import { clientAdminCmsToolsMediaMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState } from "react";
import { Alert, App, Button, Form, Input } from "antd";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { updateCmsMediaAction } from "@xsaas/app/generated/browser/cms.ts";
import { updateCmsMediaSchema } from "@xsaas/saas-server/modules/cms/schemas/media.schema.ts";
import { CMS_MEDIA_ALT_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { useWarnAfterCmsWrite } from "../../../_components/zone-purge-warning";
import { useMessages } from "@xsaas/i18n/client.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";

/** @aiPurpose Keep alt clearing and validation consistent with the server. @aiUsage Supply current alt and media ID from the detail read. @aiBehavior Failed writes retain the input; empty strings clear alt. */
export function EditAltText({ mediaId, currentAlt }: EditAltTextProps) {
  const t = useMessages(clientAdminCmsToolsMediaMessages);
  const validation = useMessages(clientValidationMessages);
  const { message } = App.useApp();
  const warnAfterCmsWrite = useWarnAfterCmsWrite();
  const [isEditing, setIsEditing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const form = useForm({ resolver: zodResolver(updateCmsMediaSchema), defaultValues: { mediaId, alt: currentAlt || "" } });
  const router = useRouter();
  const { execute, isExecuting } = useAction(updateCmsMediaAction, {
    onSuccess: ({ data }) => {
      void message.success(t.altUpdateSuccess());
      warnAfterCmsWrite(data);
      setIsEditing(false);
      setErrorMessage(undefined);
      router.refresh();
    },
    onError: ({ error }) => {
      const text = error.serverError?.message || t.altUpdateError();
      setErrorMessage(text);
      void message.error(text);
    },
  });

  if (!isEditing) {
    return <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between"><span>{t.altText()}</span>
        <Button size="small" onClick={() => {
          form.reset({ mediaId, alt: currentAlt || "" });
          setIsEditing(true);
        }}>{t.edit()}</Button>
      </div>
      <p>{currentAlt || t.noAltTextSet()}</p>
    </div>;
  }

  return <form method="post" onSubmit={form.handleSubmit((values) => {
    setErrorMessage(undefined);
    execute({ ...values, alt: (values.alt ?? "").trim() });
  })}>
    <Form component={false} layout="vertical">
      <Controller name="alt" control={form.control} render={({ field, fieldState }) => (
        <Form.Item label={t.altText()} htmlFor="alt-text" validateStatus={fieldState.error ? "error" : undefined}
          help={translateValidationKey(validation.format, fieldState.error?.message)}>
          <Input {...field} id="alt-text" value={field.value ?? ""} maxLength={CMS_MEDIA_ALT_MAX_LENGTH}
            aria-invalid={Boolean(fieldState.error)} placeholder={t.altPlaceholder()} disabled={isExecuting} />
        </Form.Item>
      )} />
      {errorMessage && <Alert type="error" showIcon message={errorMessage} />}
      <div className="flex flex-wrap gap-2">
        <Button type="primary" htmlType="submit" loading={isExecuting}>{t.saveAltText()}</Button>
        <Button disabled={isExecuting} onClick={() => {
          setIsEditing(false);
          setErrorMessage(undefined);
        }}>{t.cancel()}</Button>
      </div>
    </Form>
  </form>;
}

interface EditAltTextProps {
  mediaId: string;
  currentAlt: string | null;
}
