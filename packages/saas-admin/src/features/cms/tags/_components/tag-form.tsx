/** @aiPurpose Edit tags through the existing validation and actions with Ant Design form presentation. */
"use client";
import { clientAdminCmsMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState } from "react";
import { Alert, App, Button, Card, Form, Input, Modal } from "antd";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { createCmsTagAction, updateCmsTagAction, deleteCmsTagAction } from "@xsaas/app/generated/browser/cms.ts";
import { createCmsTagActionSchema } from "@xsaas/saas-server/modules/cms/schemas/tag.schema.ts";
import { CMS_COLOR_MAX_LENGTH, CMS_TAG_DESCRIPTION_MAX_LENGTH, CMS_TAG_NAME_MAX_LENGTH, SLUG_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { generateSlug } from "@xsaas/saas-server/runtime/utils/slugify.ts";
import type { CmsTag } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { useWarnAfterCmsWrite } from "../../_components/zone-purge-warning";

/** @aiPurpose Own one RHF form for tag fields and preserve failed input. @aiUsage Supply an existing tag only in edit mode; all writes use the original safe-actions. */
export function TagForm({ mode, tag }: TagFormProps) {
  const t = useMessages(clientAdminCmsMessages);
  const validation = useMessages(clientValidationMessages);
  const { message } = App.useApp();
  const warnAfterCmsWrite = useWarnAfterCmsWrite();
  const router = useRouter();
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const form = useForm({ resolver: zodResolver(createCmsTagActionSchema), defaultValues: {
    name: tag?.name || "", slug: tag?.slug || "", description: tag?.description || "", color: tag?.color || "#000000",
  } });
  const { execute: createTag, isExecuting: isCreating } = useAction(createCmsTagAction, {
    onSuccess: ({ data }) => {
      void message.success(t.tagCreated());
      warnAfterCmsWrite(data);
      router.push("/admin/cms/tags");
    },
    onError: ({ error }) => {
      const text = error.serverError?.message || t.tagCreateError();
      setErrorMessage(text);
      void message.error(text);
    },
  });
  const { execute: updateTag, isExecuting: isUpdating } = useAction(updateCmsTagAction, {
    onSuccess: ({ data }) => {
      void message.success(t.tagUpdated());
      warnAfterCmsWrite(data);
      router.push("/admin/cms/tags");
    },
    onError: ({ error }) => {
      const text = error.serverError?.message || t.tagUpdateError();
      setErrorMessage(text);
      void message.error(text);
    },
  });
  const { execute: deleteTag, isExecuting: isDeleting } = useAction(deleteCmsTagAction, {
    onSuccess: ({ data }) => {
      void message.success(t.tagDeleted());
      warnAfterCmsWrite(data);
      router.push("/admin/cms/tags");
    },
    onError: ({ error }) => {
      const text = error.serverError?.message || t.tagDeleteError();
      setErrorMessage(text);
      void message.error(text);
    },
  });
  const isExecuting = isCreating || isUpdating || isDeleting;

  return <form method="post" onSubmit={form.handleSubmit((values) => {
    if (isExecuting) {
      return;
    }
    setErrorMessage(undefined);
    if (mode === "create") {
      createTag(values);
    } else if (tag) {
      updateTag({ id: tag.id, ...values });
    }
  })} className="flex min-w-0 flex-col gap-4">
    <Card title={t.tagDetails()}>
      <Form component={false} layout="vertical" disabled={isExecuting}>
        <Controller name="name" control={form.control} render={({ field, fieldState }) => <Form.Item
          label={t.nameRequiredLabel()} htmlFor="tag-name" validateStatus={fieldState.error ? "error" : undefined}
          help={translateValidationKey(validation.format, fieldState.error?.message)}>
          <Input {...field} id="tag-name" maxLength={CMS_TAG_NAME_MAX_LENGTH} aria-invalid={Boolean(fieldState.error)}
            placeholder={t.namePlaceholder()} onChange={(event) => {
              field.onChange(event);
              if (mode === "create" && !isSlugManuallyEdited) {
                form.setValue("slug", generateSlug(event.target.value), { shouldDirty: true });
              }
            }} />
        </Form.Item>} />
        <Controller name="slug" control={form.control} render={({ field, fieldState }) => <Form.Item
          label={t.slugRequiredLabel()} htmlFor="tag-slug" validateStatus={fieldState.error ? "error" : undefined}
          help={fieldState.error ? translateValidationKey(validation.format, fieldState.error.message) : t.tagSlugHelp()}>
          <Input {...field} id="tag-slug" maxLength={SLUG_MAX_LENGTH} aria-invalid={Boolean(fieldState.error)}
            placeholder={t.slugPlaceholder()} onChange={(event) => {
              field.onChange(event);
              setIsSlugManuallyEdited(true);
            }} />
        </Form.Item>} />
        <Controller name="color" control={form.control} render={({ field, fieldState }) => <Form.Item
          label={t.color()} htmlFor="tag-color" validateStatus={fieldState.error ? "error" : undefined}
          help={translateValidationKey(validation.format, fieldState.error?.message)}>
          <div className="flex gap-2">
            <Input type="color" aria-label={t.color()} value={field.value ?? ""} disabled={isExecuting}
              onChange={field.onChange} className="w-12 shrink-0" />
            <Input {...field} id="tag-color" value={field.value ?? ""} maxLength={CMS_COLOR_MAX_LENGTH}
              aria-invalid={Boolean(fieldState.error)} placeholder="#000000" />
          </div>
        </Form.Item>} />
        <Controller name="description" control={form.control} render={({ field, fieldState }) => <Form.Item
          label={t.description()} htmlFor="tag-description" validateStatus={fieldState.error ? "error" : undefined}
          help={translateValidationKey(validation.format, fieldState.error?.message)}>
          <Input.TextArea {...field} id="tag-description" value={field.value ?? ""} maxLength={CMS_TAG_DESCRIPTION_MAX_LENGTH}
            aria-invalid={Boolean(fieldState.error)} placeholder={t.tagDescriptionPlaceholder()} rows={3} />
        </Form.Item>} />
      </Form>
    </Card>
    {errorMessage && <Alert type="error" showIcon message={errorMessage} />}
    <div className="flex flex-wrap items-center gap-2">
      <Button type="primary" htmlType="submit" loading={isCreating || isUpdating} disabled={isExecuting}>
        {mode === "create" ? t.createTag() : t.updateTag()}
      </Button>
      <Button disabled={isExecuting} onClick={() => router.push("/admin/cms/tags")}>{t.cancel()}</Button>
      {mode === "edit" && <Button danger disabled={isExecuting} onClick={() => {
        setErrorMessage(undefined);
        setDeleteOpen(true);
      }}>{t.delete()}</Button>}
    </div>
    <Modal title={t.confirmTitle()} open={deleteOpen} okText={t.delete()} cancelText={t.cancel()}
      okButtonProps={{ danger: true }} confirmLoading={isDeleting} cancelButtonProps={{ disabled: isExecuting }}
      closable={!isExecuting} keyboard={!isExecuting} maskClosable={!isExecuting} onCancel={() => setDeleteOpen(false)}
      onOk={() => {
        if (tag && !isExecuting) {
          setErrorMessage(undefined);
          deleteTag({ id: tag.id });
        }
      }}>
      <p>{t.deleteTagDescription()}</p>
      {errorMessage && <Alert type="error" showIcon message={errorMessage} />}
    </Modal>
  </form>;
}

interface TagFormProps {
  mode: "create" | "edit";
  tag?: CmsTag;
}
