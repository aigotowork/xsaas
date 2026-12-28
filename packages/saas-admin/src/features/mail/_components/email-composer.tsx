/** @aiPurpose Composes plain-text mail with durable request keys and recoverable browser drafts. */
"use client";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientAdminMailOutboundMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useEffect, useId, useState } from "react";
import { Alert, App, Button, Form, Input, Space, Typography } from "antd";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, type UseFormReturn } from "react-hook-form";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { EMAIL_SUBJECT_MAX_LENGTH, EMAIL_TEXT_MAX_LENGTH } from "@xsaas/saas-server/modules/email/constants.ts";
import { EMAIL_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import type { EmailReceipt, EmailRequestLookup } from "@xsaas/saas-server/modules/email/index.ts";
import { composeEmailSchema, recoverEmailSchema, type ComposeEmailInput } from "@xsaas/saas-server/modules/communications/schemas/email.schema.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { sendEmailAction } from "@xsaas/app/generated/browser/mail-compose.ts";
import { adminFindMailRequestAction } from "@xsaas/app/generated/browser/mail-admin.ts";
import { restoreEmailDraft } from "./email-draft";

/** @aiPurpose Embeds manual contact or inbound reply composition. @aiUsage Supply a fixed userId, address or inboundMessageId; server actions authorize every submission. */
export function EmailComposer({ actorUserId, inboundMessageId = null, userId = null, address = "", subject = "" }: EmailComposerProps) {
  const t = useMessages(clientAdminMailOutboundMessages);
  const fieldPrefix = useId();
  const recipientId = `${fieldPrefix}-mail-recipient`;
  const subjectId = `${fieldPrefix}-mail-subject`;
  const textId = `${fieldPrefix}-mail-text`;
  const { message } = App.useApp();
  const [receipt, setReceipt] = useState<EmailReceipt | null>(null);
  const [retiredId, setRetiredId] = useState<string | null>(null);
  const [initialValues] = useState(() => initialDraft({ inboundMessageId, userId, address, subject }));
  const form = useForm<ComposeEmailInput>({ resolver: zodResolver(composeEmailSchema), defaultValues: initialValues });
  const storageKey = `mail-draft:${actorUserId}:${inboundMessageId ?? userId ?? address}`;
  const send = useAction(sendEmailAction, {
    onSuccess: ({ data }) => {
      if (data) {
        setReceipt(data.receipt);
        discardDraft(storageKey);
        void message.success(t.accepted());
      }
    },
    onError: ({ error }) => { void message.error(error.serverError?.message ?? t.error()); },
  });
  const recovery = useAction(adminFindMailRequestAction, {
    onSuccess: ({ data }) => {
      if (data?.state === "found") {
        setReceipt(data.receipt);
        discardDraft(storageKey);
      } else if (data?.state === "retired") {
        setRetiredId(data.messageId);
        discardDraft(storageKey);
      } else {
        void message.info(t.notConfirmed());
      }
    },
    onError: ({ error }) => { void message.error(error.serverError?.message ?? t.error()); },
  });
  const ready = useEmailDraft({ form, storageKey, inboundMessageId, userId });
  const busy = send.isPending || recovery.isPending;
  const disabled = busy || !ready;
  const acceptedId = receipt?.messageId ?? retiredId;
  if (acceptedId) {
    return <EmailAcceptance receipt={receipt} messageId={acceptedId} />;
  }
  function submit(input: ComposeEmailInput) {
    saveDraft({ storageKey, draft: input });
    send.execute(input);
  }
  function recover() {
    const parsed = recoverEmailSchema.safeParse({ requestKey: form.getValues("requestKey") });
    if (parsed.success) {
      recovery.execute({ query: parsed.data });
    }
  }
  return <Form component={false} layout="vertical">
    <form method="post" onSubmit={form.handleSubmit(submit)} aria-label={t.compose()} className="flex flex-col gap-4">
    <EmailRecipientField form={form} inboundMessageId={inboundMessageId} userId={userId} disabled={disabled} recipientId={recipientId} />
    <EmailContentFields form={form} inboundMessageId={inboundMessageId} disabled={disabled} subjectId={subjectId} textId={textId} />
    <EmailComposeFeedback hasErrors={Object.keys(form.formState.errors).length > 0} recoveryState={recovery.result.data?.state} />
    <Space wrap>
      <Button type="primary" htmlType="submit" loading={send.isPending} disabled={disabled}>{t.send()}</Button>
      <Button htmlType="button" loading={recovery.isPending} disabled={disabled} onClick={recover}>{t.recover()}</Button>
    </Space>
    </form>
  </Form>;
}

function EmailComposeFeedback({ hasErrors, recoveryState }: { hasErrors: boolean; recoveryState: EmailRequestLookup["state"] | undefined }) {
  const t = useMessages(clientAdminMailOutboundMessages);
  return <>
    {hasErrors && <Alert type="error" showIcon message={t.error()} />}
    {recoveryState === "not-found" && <Alert type="warning" showIcon role="status" message={t.notConfirmed()} />}
  </>;
}

function EmailRecipientField({ form, inboundMessageId, userId, disabled, recipientId }: {
  form: UseFormReturn<ComposeEmailInput>;
  inboundMessageId: string | null;
  userId: string | null;
  disabled: boolean;
  recipientId: string;
}) {
  const t = useMessages(clientAdminMailOutboundMessages);
  const validation = useMessages(clientValidationMessages);
  return (
    <>
      {!inboundMessageId && (userId ? <Typography.Paragraph>{t.userId()}: {userId}</Typography.Paragraph> : <Controller control={form.control} name="recipient.address" render={({ field, fieldState }) => <Form.Item label={t.recipient()} htmlFor={recipientId} required validateStatus={fieldState.error ? "error" : undefined} help={fieldState.error?.message ? <span id={`${recipientId}-error`}>{translateValidationKey(validation.format, fieldState.error.message)}</span> : undefined}>
        <Input {...field} id={recipientId} type="email" maxLength={EMAIL_MAX_LENGTH} autoComplete="email" required disabled={disabled} aria-invalid={Boolean(fieldState.error)} aria-describedby={fieldState.error ? `${recipientId}-error` : undefined} />
      </Form.Item>} />)}
    </>
  );
}

function EmailContentFields({ form, inboundMessageId, disabled, subjectId, textId }: {
  form: UseFormReturn<ComposeEmailInput>;
  inboundMessageId: string | null;
  disabled: boolean;
  subjectId: string;
  textId: string;
}) {
  const t = useMessages(clientAdminMailOutboundMessages);
  const validation = useMessages(clientValidationMessages);
  return (
    <>
      {!inboundMessageId && <Controller control={form.control} name="content.subject" render={({ field, fieldState }) => <Form.Item label={t.subject()} htmlFor={subjectId} required validateStatus={fieldState.error ? "error" : undefined} help={fieldState.error?.message ? <span id={`${subjectId}-error`}>{translateValidationKey(validation.format, fieldState.error.message)}</span> : undefined}>
        <Input {...field} id={subjectId} maxLength={EMAIL_SUBJECT_MAX_LENGTH} required disabled={disabled} aria-invalid={Boolean(fieldState.error)} aria-describedby={fieldState.error ? `${subjectId}-error` : undefined} />
      </Form.Item>} />}
      <Controller control={form.control} name="content.text" render={({ field, fieldState }) => <Form.Item label={t.text()} htmlFor={textId} required validateStatus={fieldState.error ? "error" : undefined} help={fieldState.error?.message ? <span id={`${textId}-error`}>{translateValidationKey(validation.format, fieldState.error.message)}</span> : undefined}>
        <Input.TextArea {...field} id={textId} rows={12} maxLength={EMAIL_TEXT_MAX_LENGTH} showCount required disabled={disabled} aria-invalid={Boolean(fieldState.error)} aria-describedby={fieldState.error ? `${textId}-error` : undefined} />
      </Form.Item>} />
    </>
  );
}

function EmailAcceptance({ receipt, messageId }: { receipt: EmailReceipt | null; messageId: string }) {
  const t = useMessages(clientAdminMailOutboundMessages);
  return <Alert showIcon role="status" type={!receipt ? "info" : receipt.submission === "unknown" ? "warning" : "success"} message={!receipt ? t.retired() : receipt.submission === "unknown" ? t.unknown() : t.accepted()} description={<Space direction="vertical">
    <Typography.Text copyable>{messageId}</Typography.Text>
    <Typography.Text>{t.acceptanceNotice()}</Typography.Text>
    {receipt && <Typography.Text>{t.submission()}: {t.format(`values.${receipt.submission}`)} · {t.delivery()}: {t.format(`values.${receipt.delivery}`)} · {t.queue()}: {t.format(`values.${receipt.queue}`)}</Typography.Text>}
    <Link href={`/admin/mail/sent?messageId=${encodeURIComponent(messageId)}`}>{t.sent()}</Link>
  </Space>} />;
}

function useEmailDraft({ form, storageKey, inboundMessageId, userId }: { form: UseFormReturn<ComposeEmailInput>; storageKey: string; inboundMessageId: string | null; userId: string | null }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(storageKey);
      const draft: unknown = stored ? JSON.parse(stored) : null;
      const restored = restoreEmailDraft({ value: draft, inboundMessageId, userId });
      if (restored) {
        form.reset(restored);
      }
    } catch {
      // Disabled storage still leaves a usable in-memory draft.
    }
    setReady(true);
    return form.subscribe({ formState: { values: true }, callback: ({ values }) => saveDraft({ storageKey, draft: values }) });
  }, [form, storageKey, inboundMessageId, userId]);
  return ready;
}

function initialDraft({ inboundMessageId, userId, address, subject }: Required<Omit<EmailComposerProps, "actorUserId">>): ComposeEmailInput {
  return { requestKey: createRandomId(), requestedAt: new Date().toISOString(), inboundMessageId,
    recipient: inboundMessageId ? null : userId ? { kind: "user", userId } : { kind: "external", address }, content: { subject, text: "" } };
}

function saveDraft({ storageKey, draft }: { storageKey: string; draft: unknown }) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(draft));
  } catch {
    // A full or disabled storage keeps the in-memory draft and original key intact.
  }
}

function discardDraft(storageKey: string) {
  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    // Acceptance remains confirmed even when browser storage is disabled.
  }
}

interface EmailComposerProps { actorUserId: string; inboundMessageId?: string | null; userId?: string | null; address?: string; subject?: string }
