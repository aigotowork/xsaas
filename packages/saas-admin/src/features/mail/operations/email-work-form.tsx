/** @aiPurpose Shows email readiness and safe recovery controls within the shared Ant Design admin shell. */
"use client";
import { clientAdminMailOperationsMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, App, Button, Card, Descriptions, Form, Input, Popconfirm, Space, Statistic, Tag } from "antd";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { EmailDiagnosticView } from "@xsaas/saas-server/modules/email/index.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { emailMessageIdSchema } from "@xsaas/saas-server/modules/communications/schemas/email.schema.ts";
import { adminDeleteMailContentAction, adminRetryMailWorkAction } from "@xsaas/app/generated/browser/mail-admin.ts";

/** @aiPurpose Validate one stored message before invoking original recovery operations. @aiUsage Provide real diagnostics and an optional message ID from the current investigation. */
export function EmailWorkForm({ messageId, diagnostics }: { messageId: string; diagnostics: EmailDiagnosticView }) {
  const t = useMessages(clientAdminMailOperationsMessages);
  const validation = useMessages(clientValidationMessages);
  const { message } = App.useApp();
  const router = useRouter();
  const form = useForm<{ messageId: string }>({ resolver: zodResolver(emailMessageIdSchema), defaultValues: { messageId } });
  const retry = useAction(adminRetryMailWorkAction, {
    onSuccess: ({ data }) => {
      void message.info(t.format(data?.state === "scheduled" ? "scheduled" : "refused"));
      router.refresh();
    },
    onError: ({ error }) => { void message.error(error.serverError?.message ?? t.error()); },
  });
  const remove = useAction(adminDeleteMailContentAction, {
    onSuccess: ({ data }) => {
      if (data?.state === "expired") {
        void message.success(t.expired());
      }
      router.refresh();
    },
    onError: ({ error }) => { void message.error(error.serverError?.message ?? t.error()); },
  });
  const pending = retry.isPending || remove.isPending;
  function submit(kind: "parse" | "send" | "remove") {
    return form.handleSubmit((input) => {
      if (kind === "remove") {
        remove.execute({ params: input });
      } else {
        retry.execute({ params: input, body: { kind } });
      }
    })();
  }
  return (
    <Space direction="vertical" size="large" className="w-full">
      <Tag>{t.format(diagnostics.mode)}</Tag>
      <Alert type="info" showIcon message={t.remoteNotice()} />
      <Descriptions bordered column={{ xs: 1, md: 2 }} items={[
        ...diagnostics.localChecks.map((check) => ({ key: check.key, label: t.format(check.key), children: t.format(check.state) })),
        ...diagnostics.remoteChecks.map((check) => ({ key: check.key, label: t.format(check.key), children: t.format(check.state) })),
      ]} />
      <Space wrap size="large">{(["parse", "notAccepted", "unknown"] as const).map((key) => <Statistic key={key} title={t.format(key)} value={diagnostics.failures[key]} />)}</Space>
      <Card title={t.maintenance()}>
        <Form component={false} layout="vertical">
        <form method="post" onSubmit={(event) => { event.preventDefault(); void submit("send"); }}>
          <Controller control={form.control} name="messageId" render={({ field, fieldState }) => <Form.Item label={t.messageId()} htmlFor="mail-work-message-id" required validateStatus={fieldState.error ? "error" : undefined} help={fieldState.error?.message ? translateValidationKey(validation.format, fieldState.error.message) : undefined}>
            <Input {...field} id="mail-work-message-id" maxLength={ID_MAX_LENGTH} disabled={pending} required aria-invalid={Boolean(fieldState.error)} />
          </Form.Item>} />
          <Space wrap>
            <Button disabled={pending} onClick={() => { void submit("parse"); }}>{t.retryParse()}</Button>
            <Button type="primary" htmlType="submit" loading={retry.isPending} disabled={pending}>{t.retrySend()}</Button>
            <Popconfirm title={t.confirm()} description={t.deletion()} okText={t.remove()} cancelText={t.cancel()} onConfirm={() => submit("remove")}>
              <Button danger disabled={pending} loading={remove.isPending}>{t.remove()}</Button>
            </Popconfirm>
          </Space>
        </form>
        </Form>
        {retry.result.data && <Alert role="status" showIcon className="mt-4" type={retry.result.data.state === "scheduled" ? "info" : "warning"} message={t.format(retry.result.data.state === "scheduled" ? "scheduled" : "refused")} />}
        {remove.result.data?.state === "expired" && <Alert role="status" showIcon className="mt-4" type="success" message={t.expired()} />}
      </Card>
      <Space wrap>
        <Button href={diagnostics.providerConsoleUrl} target="_blank" rel="noreferrer">{t.provider()}</Button>
      </Space>
    </Space>
  );
}
