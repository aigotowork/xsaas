"use client";
import { clientAdminCustomerApiKeysMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, App, Button, Form, Input, Modal, Typography } from "antd";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { API_KEY_AUDIT_REASON_MAX_LENGTH } from "@xsaas/saas-server/modules/api-keys/audit-contracts.ts";
import type { AdminCustomerApiKey } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { revokeCustomerApiKeySchema, type RevokeCustomerApiKeyInput } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import { revokeCustomerApiKeyAction } from "@xsaas/app/generated/browser/administration.ts";

/** @aiPurpose Render revoke customer api key dialog within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function RevokeCustomerApiKeyDialog({ apiKey, onCancel, onRevoked }: {
  apiKey: Pick<AdminCustomerApiKey, "id" | "name" | "userId">;
  onCancel: () => void;
  onRevoked: () => void;
}) {
  const t = useMessages(clientAdminCustomerApiKeysMessages);
  const validation = useMessages(clientValidationMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<RevokeCustomerApiKeyInput>({
    resolver: zodResolver(revokeCustomerApiKeySchema),
    defaultValues: { userId: apiKey.userId ?? "", keyId: apiKey.id, reason: "" },
  });
  const { execute, isPending } = useAction(revokeCustomerApiKeyAction, {
    onSuccess: ({ data }) => {
      if (data?.success) {
        onRevoked();
        void message.success(t.revokedSuccess());
      } else {
        setError(t.revokeError());
        void message.error(t.revokeError());
      }
    },
    onError: ({ error: actionError }) => {
      const text = actionError.serverError?.message ?? t.revokeError();
      setError(text);
      void message.error(text);
    },
  });
  const submit = form.handleSubmit((input) => {
    if (!isPending) {
      setError(null);
      execute(input);
    }
  });
  return <Modal open title={t.revokeTitle()} okText={t.revoke()} cancelText={t.cancel()}
    okButtonProps={{ danger: true, disabled: isPending }} confirmLoading={isPending} closable={!isPending} maskClosable={!isPending}
    keyboard={!isPending} cancelButtonProps={{ disabled: isPending }} onCancel={onCancel}
    onOk={() => { void submit(); }}>
    <Typography.Paragraph>{t.revokeDescription({ name: apiKey.name ?? apiKey.id })}</Typography.Paragraph>
    <form method="post" onSubmit={submit}>
      <Form component={false} layout="vertical" disabled={isPending}>
        <Controller control={form.control} name="reason" render={({ field, fieldState }) => <Form.Item
          label={t.reason()} htmlFor="customer-key-revoke-reason" required
          validateStatus={fieldState.invalid ? "error" : undefined} help={translateValidationKey(validation.format, fieldState.error?.message)}>
          <Input.TextArea {...field} id="customer-key-revoke-reason" aria-required aria-invalid={fieldState.invalid}
            rows={3} showCount maxLength={API_KEY_AUDIT_REASON_MAX_LENGTH} />
        </Form.Item>} />
        {error ? <Alert type="error" showIcon message={error} role="status" action={<Button onClick={() => router.refresh()}>{t.refresh()}</Button>} /> : null}
      </Form>
    </form>
  </Modal>;
}
