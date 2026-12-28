/** @aiPurpose Create internal keys with shared validation and a one-time secret reveal. */
"use client";
import { clientAdminOperationsApiMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, App, Button, Checkbox, Descriptions, Form, Input, Modal, Select, Typography } from "antd";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useState } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useAdminCopy } from "@xsaas/saas-admin/features/_components/console/use-admin-copy.ts";
import type { ScopeOption } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { API_KEY_EXPIRY_DAY_OPTIONS, API_KEY_NAME_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { createAdminApiKeySchema, type CreateAdminApiKeySchema } from "@xsaas/saas-server/modules/identity/schemas/admin-api-key.schema.ts";
import { createAdminApiKeyAction } from "@xsaas/app/generated/browser/administration.ts";

/** @aiPurpose Receive private endpoint addresses only through authenticated page data. */
export interface AdminApiEndpoints {
  rest: string;
  mcp: string;
}

/** @aiPurpose Own key creation and ephemeral secret state. @aiUsage Pass server-resolved scopes and endpoints; RHF owns all fields.
 * @aiBehavior Keep the one-time secret until Done, then discard it and refresh metadata.
 */
export function CreateAdminApiKeyDialog({ scopeOptions, endpoints, disabled = false }: { scopeOptions: ScopeOption[]; endpoints: AdminApiEndpoints; disabled?: boolean }) {
  const t = useMessages(clientAdminOperationsApiMessages);
  const validation = useMessages(clientValidationMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const { copy } = useAdminCopy();
  const [open, setOpen] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const form = useForm<CreateAdminApiKeySchema>({ resolver: zodResolver(createAdminApiKeySchema), defaultValues: { name: "", scopes: [], expiresInDays: undefined } });
  const { execute, isExecuting } = useAction(createAdminApiKeyAction, {
    onError: ({ error }) => { void message.error(error.serverError?.message || t.createError()); },
    onSuccess: ({ data }) => {
      if (!data?.secret) {
        void message.error(t.createError());
        return;
      }
      setSecret(data.secret);
      form.reset();
      void message.success(t.createdToast());
    },
  });
  function close() {
    if (isExecuting) {
      return;
    }
    setOpen(false);
    setSecret(null);
    form.reset();
    if (secret) {
      router.refresh();
    }
  }
  return <>
    <Button type="primary" disabled={disabled} onClick={() => setOpen(true)}>{t.createTrigger()}</Button>
    <Modal open={open} title={t.format(secret ? "secretTitle" : "createTitle")} footer={null} onCancel={() => {
      if (!secret) {
        close();
      }
    }} maskClosable={false} closable={!isExecuting && !secret} keyboard={!isExecuting && !secret} destroyOnHidden width={640}>
      {secret ? <div className="flex flex-col gap-4">
        <Alert type="warning" showIcon message={t.secretDescription()} />
        <Typography.Paragraph code className="break-all" aria-label={t.secretTitle()}>{secret}</Typography.Paragraph>
        <Button onClick={() => void copy({ value: secret })}>{t.copyKey()}</Button>
        <Descriptions column={1} items={Object.entries(endpoints).map(([key, url]) => ({ key, label: key.toUpperCase(), children: <Typography.Text code copyable className="break-all">{url}</Typography.Text> }))} />
        <Typography.Paragraph>{t.secretUsage.rich( { authorization: () => <code>Authorization: Bearer &lt;key&gt;</code> })}</Typography.Paragraph>
        <Button type="primary" onClick={close}>{t.done()}</Button>
      </div> : <>
        <Typography.Paragraph>{t.createDescription.rich( { scope: (chunks) => <code>{chunks}</code> })}</Typography.Paragraph>
        <form method="post" onSubmit={form.handleSubmit((values) => {
          if (!disabled && !isExecuting) {
            execute(values);
          }
        })}>
          <Form component={false} layout="vertical" disabled={disabled || isExecuting}>
            <Controller control={form.control} name="name" render={({ field, fieldState }) => <Form.Item label={t.name()} htmlFor="admin-key-name" required validateStatus={fieldState.error ? "error" : undefined} help={fieldState.error?.message ? translateValidationKey(validation.format, fieldState.error.message) : undefined}>
              <Input {...field} id="admin-key-name" aria-label={t.name()} maxLength={API_KEY_NAME_MAX_LENGTH} placeholder={t.namePlaceholder()} autoComplete="off" disabled={isExecuting} aria-invalid={Boolean(fieldState.error)} />
            </Form.Item>} />
            <Controller control={form.control} name="scopes" render={({ field, fieldState }) => <Form.Item label={t.internalScopes()} required validateStatus={fieldState.error ? "error" : undefined} help={fieldState.error?.message ? translateValidationKey(validation.format, fieldState.error.message) : undefined}>
              <Checkbox.Group value={field.value} onChange={field.onChange} disabled={isExecuting} aria-label={t.internalScopes()} options={scopeOptions.map((option) => ({ value: option.name, label: <div><Typography.Text code>{option.name}</Typography.Text><div>{option.description}</div></div> }))} className="flex flex-col gap-3" />
            </Form.Item>} />
            <Controller control={form.control} name="expiresInDays" render={({ field, fieldState }) => <Form.Item label={t.expiry()} htmlFor="admin-key-expiry" validateStatus={fieldState.error ? "error" : undefined} help={fieldState.error?.message ? translateValidationKey(validation.format, fieldState.error.message) : undefined}>
              <Select id="admin-key-expiry" value={field.value ?? 0} onChange={(value) => field.onChange(value || undefined)} onBlur={field.onBlur} disabled={isExecuting} options={[{ value: 0, label: t.neverExpires() }, ...API_KEY_EXPIRY_DAY_OPTIONS.map((days) => ({ value: days, label: t.days( { days }) }))]} />
            </Form.Item>} />
            <div className="flex justify-end gap-2">
              <Button onClick={close} disabled={isExecuting}>{t.cancel()}</Button>
              <Button type="primary" htmlType="submit" loading={isExecuting} disabled={disabled || isExecuting}>{t.createKey()}</Button>
            </div>
          </Form>
        </form>
      </>}
    </Modal>
  </>;
}
