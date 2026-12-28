/** @aiPurpose Contact the original submitter through one fixed channel and recover durable acceptance by the original key. */
"use client";
import { createRandomUuid } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientAdminFeedbackInboxMessages, clientAdminMailOutboundMessages, clientNotificationsMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, App, Button, Card, Form, Input, Pagination, Radio, Space, Table, Typography, type TableColumnsType } from "antd";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useRef, useState } from "react";
import { Controller, useForm, type UseFormReturn } from "react-hook-form";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { Link, useRouter as useLocalizedRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { FeedbackContactAttempt, FeedbackContactPage, FeedbackContactReceipt, FeedbackDetail } from "@xsaas/saas-server/modules/feedback/index.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { feedbackContactDraftSchema, FEEDBACK_CONTACT_TITLE_MAX_LENGTH, FEEDBACK_MESSAGE_MAX_LENGTH, type ContactFeedbackInput, type FeedbackContactDraftInput } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import { contactFeedbackAction, getFeedbackContactAction } from "@xsaas/app/generated/browser/feedback-admin.ts";

/** @aiPurpose Compose one contact and inspect independently paged contact receipts. @aiUsage Authorized RSC data supplies fixed target eligibility; retries keep the original command and key until an explicit new contact. */
export function FeedbackContactPanel({ feedback, contacts, collectionQuery }: { feedback: Pick<FeedbackDetail, "id" | "contactOptions">; contacts: FeedbackContactPage; collectionQuery: string }) {
  const t = useMessages(clientAdminFeedbackInboxMessages);
  const { channel, setChannel, receipt, replayed, attempt, form, send, recover, beginContact, startAnotherContact } = useFeedbackContactAttempt(feedback);
  const pending = send.isPending || recover.isPending;
  const accepted = receipt?.acceptance.state === "accepted";
  const locked = pending || attempt.current !== null || accepted;
  const channelLocked = locked || receipt !== null;
  const available = feedback.contactOptions.email.available || feedback.contactOptions.notification.available;
  const detailQuery = new URLSearchParams(collectionQuery);
  detailQuery.set("contactPage", String(contacts.page));
  const returnTo = `/admin/feedback/${feedback.id}?${detailQuery}`;

  return <Card title={t.contactTitle()}>
    <Typography.Paragraph>{t.contactDescription()}</Typography.Paragraph>
    <div className="flex flex-col gap-6">
      {available ? <Form component={false} layout="vertical">
        <form method="post" className="flex flex-col gap-4" onSubmit={form.handleSubmit(beginContact)}>
          <FeedbackContactFields form={form} contactOptions={feedback.contactOptions} channel={channel} onChannelChange={setChannel} locked={locked} channelLocked={channelLocked} />
          <Space wrap>
            <Button type="primary" htmlType="submit" loading={send.isPending} disabled={pending || accepted}>{t.contactSend()}</Button>
            {(attempt.current || receipt) && <Button disabled={pending} onClick={() => {
              const requestKey = attempt.current?.requestKey ?? receipt?.requestKey;
              if (requestKey) {
                recover.execute({ feedbackId: feedback.id, requestKey });
              }
            }}>{t.contactRecover()}</Button>}
          </Space>
        </form>
      </Form> : <p>{t.contactNoChannels()}</p>}
      {receipt && <ContactResult receipt={receipt} replayed={replayed} returnTo={returnTo} />}
      {(attempt.current || receipt) && <div>
        <Typography.Paragraph>{t.contactNewWarning()}</Typography.Paragraph>
        <Button disabled={pending} onClick={startAnotherContact}>{t.contactNew()}</Button>
      </div>}
      <ContactHistory contacts={contacts} feedbackId={feedback.id} collectionQuery={collectionQuery}
        disabled={pending || attempt.current !== null || receipt !== null}
        onRecover={(requestKey) => recover.execute({ feedbackId: feedback.id, requestKey })} />
    </div>
  </Card>;
}

function useFeedbackContactAttempt(feedback: Pick<FeedbackDetail, "id" | "contactOptions">) {
  const locale = useLocale();
  const router = useRouter();
  const { message } = App.useApp();
  const [channel, setChannel] = useState<"email" | "notification">(feedback.contactOptions.email.available ? "email" : "notification");
  const [receipt, setReceipt] = useState<FeedbackContactReceipt | null>(null);
  const [replayed, setReplayed] = useState(false);
  const attempt = useRef<ContactFeedbackInput | null>(null);
  const form = useForm<FeedbackContactDraftInput>({ resolver: zodResolver(feedbackContactDraftSchema), defaultValues: { subject: "", text: "" } });
  const send = useAction(contactFeedbackAction, {
    onSuccess: ({ data }) => {
      if (data) {
        receiveAttempt(data);
      }
    },
    onError: ({ error }) => { void message.error(error.serverError?.message); },
  });
  const recover = useAction(getFeedbackContactAction, {
    onSuccess: ({ data }) => {
      if (data) {
        setReceipt(data);
        setChannel(data.channel);
        setReplayed(false);
        router.refresh();
      }
    },
    onError: ({ error }) => { void message.error(error.serverError?.message); },
  });
  function receiveAttempt(result: FeedbackContactAttempt) {
    setReceipt(result);
    setReplayed(result.replayed);
    router.refresh();
  }

  function beginContact(input: FeedbackContactDraftInput) {
    attempt.current ??= { feedbackId: feedback.id, requestKey: receipt?.requestKey ?? createRandomUuid(), command: channel === "email"
      ? { channel, content: { subject: input.subject, text: input.text } }
      : { channel, content: { sourceLocale: locale, variants: [{ locale, title: input.subject, body: input.text }] } } };
    send.execute(attempt.current);
  }

  function startAnotherContact() {
    attempt.current = null;
    setReceipt(null);
    setReplayed(false);
    send.reset();
    recover.reset();
    form.reset();
  }

  return { channel, setChannel, receipt, replayed, attempt, form, send, recover, beginContact, startAnotherContact };
}

function FeedbackContactFields({ form, contactOptions, channel, onChannelChange, locked, channelLocked }: {
  form: UseFormReturn<FeedbackContactDraftInput>;
  contactOptions: FeedbackDetail["contactOptions"];
  channel: ContactFeedbackInput["command"]["channel"];
  onChannelChange: (channel: ContactFeedbackInput["command"]["channel"]) => void;
  locked: boolean;
  channelLocked: boolean;
}) {
  const t = useMessages(clientAdminFeedbackInboxMessages);
  const validation = useMessages(clientValidationMessages);
  return (
    <>
      <fieldset disabled={channelLocked}>
        <legend className="sr-only">{t.contactTitle()}</legend>
        <Radio.Group name="channel" value={channel} disabled={channelLocked}>
          <Radio value="email" disabled={!contactOptions.email.available} onChange={() => onChannelChange("email")}>{t.emailChannel()}</Radio>
          <Radio value="notification" disabled={!contactOptions.notification.available} onChange={() => onChannelChange("notification")}>{t.notificationChannel()}</Radio>
        </Radio.Group>
      </fieldset>
      {!contactOptions.email.available && <p>{t.feedback_email_missing()}</p>}
      {!contactOptions.notification.available && <p>{t.feedback_user_missing()}</p>}
      <Controller control={form.control} name="subject" render={({ field, fieldState }) => <Form.Item label={t.subject()} htmlFor="feedback-contact-subject" required validateStatus={fieldState.error ? "error" : undefined} help={fieldState.error ? translateValidationKey(validation.format, String(fieldState.error.message)) : undefined}>
        <Input {...field} id="feedback-contact-subject" aria-invalid={!!fieldState.error} maxLength={FEEDBACK_CONTACT_TITLE_MAX_LENGTH} required disabled={locked} />
      </Form.Item>} />
      <Controller control={form.control} name="text" render={({ field, fieldState }) => <Form.Item label={t.contactText()} htmlFor="feedback-contact-text" required validateStatus={fieldState.error ? "error" : undefined} help={fieldState.error ? translateValidationKey(validation.format, String(fieldState.error.message)) : undefined}>
        <Input.TextArea {...field} id="feedback-contact-text" aria-invalid={!!fieldState.error} maxLength={FEEDBACK_MESSAGE_MAX_LENGTH} rows={5} required disabled={locked} />
      </Form.Item>} />
    </>
  );
}

function ContactHistory({ contacts, feedbackId, collectionQuery, disabled, onRecover }: {
  contacts: FeedbackContactPage;
  feedbackId: string;
  collectionQuery: string;
  disabled: boolean;
  onRecover: (requestKey: string) => void;
}) {
  const t = useMessages(clientAdminFeedbackInboxMessages);
  const navigation = useLocalizedRouter();
  const columns: TableColumnsType<FeedbackContactReceipt> = [
    { title: t.contactTitle(), key: "channel", render: (_, entry) => t.format(entry.channel === "email" ? "emailChannel" : "notificationChannel") },
    { title: t.createdAt(), key: "createdAt", render: (_, entry) => <time dateTime={new Date(entry.createdAt).toISOString()}>{new Date(entry.createdAt).toISOString()}</time> },
    { title: t.state(), key: "state", render: (_, entry) => t.format(contactAcceptanceLabel(entry.acceptance.state)) },
    { title: t.open(), key: "open", render: (_, entry) => <Button disabled={disabled} onClick={() => onRecover(entry.requestKey)}>{t.contactRead()}</Button> },
  ];
  return <section aria-label={t.contactHistory()}>
        <Typography.Title level={3}>{t.contactHistory()}</Typography.Title>
        <Table<FeedbackContactReceipt> rowKey="contactId" columns={columns} dataSource={contacts.entries} pagination={false} scroll={{ x: "max-content" }} locale={{ emptyText: t.contactEmpty() }} />
        <nav aria-label={t.contactHistory()} className="mt-4">
          <Pagination current={contacts.page} pageSize={contacts.pageSize} total={contacts.totalCount} showSizeChanger={false}
            onChange={(page) => {
              const query = new URLSearchParams(collectionQuery);
              query.set("contactPage", String(page));
              navigation.push(`/admin/feedback/${feedbackId}?${query}`);
            }}
            showTotal={(count) => t.page( { page: contacts.page, count })} />
        </nav>
      </section>;
}

function ContactResult({ receipt, replayed, returnTo }: { receipt: FeedbackContactReceipt; replayed: boolean; returnTo: string }) {
  const t = useMessages(clientAdminFeedbackInboxMessages);
  const expired = receipt.acceptance.state !== "accepted" && receipt.acceptance.code?.toLowerCase().includes("expired");
  return <Alert type={receipt.acceptance.state === "accepted" ? "success" : "warning"} showIcon role="status" message={t.format(contactAcceptanceLabel(receipt.acceptance.state))} description={<div className="flex flex-col gap-2">
    {replayed && <p>{t.contactReplayed()}</p>}
    {expired && <p>{t.contactExpired()}</p>}
    <ContactTargetResult receipt={receipt} returnTo={returnTo} />
  </div>} />;
}

function ContactTargetResult({ receipt, returnTo }: { receipt: FeedbackContactReceipt; returnTo: string }) {
  const t = useMessages(clientAdminFeedbackInboxMessages);
  const mail = useMessages(clientAdminMailOutboundMessages);
  const notification = useMessages(clientNotificationsMessages);
  const target = receipt.target;
  if ("state" in target) {
    return <p>{t.contactTargetUnavailable()}</p>;
  }
  if (target.channel === "notification") {
    return target.result ? <>
      <p>{notification.published( { count: target.result.recipientCount })}</p>
      <Link href={`/admin/notifications/${target.result.notificationId}?${new URLSearchParams({ returnTo })}`}>{t.contactTarget()}</Link>
    </> : receipt.acceptance.state === "accepted" ? <p>{t.contactTargetMissing()}</p> : null;
  }
  if (target.result.state === "retired") {
    return <p>{t.contactRetired()}</p>;
  }
  if (target.result.state === "not-found") {
    return receipt.acceptance.state === "accepted" ? <p>{t.contactTargetMissing()}</p> : null;
  }
  return <>
    <p>{mail.submission()}: {mail.format(`values.${target.result.receipt.submission}`)} · {mail.delivery()}: {mail.format(`values.${target.result.receipt.delivery}`)}</p>
    {target.result.receipt.conversationId && <Link href={`/admin/mail/${target.result.receipt.conversationId}?${new URLSearchParams({ returnTo })}`}>{t.contactTarget()}</Link>}
  </>;
}

function contactAcceptanceLabel(state: FeedbackContactReceipt["acceptance"]["state"]) {
  return state === "accepted" ? "contactAccepted" : state === "rejected" ? "contactRejected" : "contactUnconfirmed";
}
