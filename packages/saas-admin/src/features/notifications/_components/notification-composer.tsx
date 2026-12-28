/** @aiPurpose Compose one immutable command, preview eligibility and recover uncertain publication results. */
"use client";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientNotificationsMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useEffect, useState, type ReactNode } from "react";
import { Controller, useForm, type FieldError, type UseFormReturn } from "react-hook-form";
import { Alert, App, Button, Card, Flex, Form, Input, Modal, Select, Typography } from "antd";
import { useFormatter, useMessages } from "@xsaas/i18n/client.ts";
import { Link, useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { NotificationCommand, NotificationRecipientPreview, Publication } from "@xsaas/saas-server/modules/notifications/index.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { notificationCommandSchema, notificationRecipientsSchema, type NotificationCommandInput } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";
import { adminFindNotificationByRequestAction, adminPreviewNotificationRecipientsAction, adminSendNotificationAction } from "@xsaas/app/generated/browser/notification-admin.ts";
import { notificationCollectionQuery } from "../navigation";

/** @aiPurpose Publish current-language plain text through the native service. @aiUsage fixedUserId locks the contextual user entry; storageKey is scoped to the authenticated admin. */
export function NotificationComposer({ initialCommand, fixedUserId, storageKey, cursor }: {
  initialCommand: NotificationCommand;
  fixedUserId?: string;
  storageKey: string;
  cursor?: string;
}) {
  const t = useMessages(clientNotificationsMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const [attempted, setAttempted] = useState(false);
  const [publication, setPublication] = useState<Publication | null>(null);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const form = useForm<NotificationCommandInput>({
    resolver: zodResolver(notificationCommandSchema),
    defaultValues: initialCommand,
  });
  const publish = useAction(adminSendNotificationAction, {
    onSuccess: ({ data }) => {
      if (data) {
        setPublication(data);
        void message.success(t.published( { count: data.recipientCount }));
        router.refresh();
      }
    },
    onError: ({ error }) => {
      void message.error(error.serverError?.message ?? t.failure());
    },
  });
  const preview = useAction(adminPreviewNotificationRecipientsAction, {
    onError: ({ error }) => {
      void message.error(error.serverError?.message ?? t.failure());
    },
  });
  const find = useAction(adminFindNotificationByRequestAction, {
    onSuccess: ({ data }) => {
      if (data) {
        setPublication(data);
        router.refresh();
      }
    },
    onError: ({ error }) => {
      void message.error(error.serverError?.message ?? t.failure());
    },
  });
  const ready = useNotificationDraft({ form, storageKey, fixedUserId, onStorageUnavailable: setStorageUnavailable, onAttemptedChange: setAttempted });
  const pending = publish.isPending || preview.isPending || find.isPending;
  const locked = attempted || pending || !ready;
  const estimate = preview.result.data;
  const collectionQuery = notificationCollectionQuery({ userId: fixedUserId, cursor });

  function submit(command: NotificationCommandInput) {
    // Persist before dispatch: a lost response must retain the exact original command and time.
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(command));
    } catch {
      setStorageUnavailable(true);
    }
    setAttempted(true);
    publish.execute({ body: command });
  }

  function startNewPublication() {
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      setStorageUnavailable(true);
    }
    form.reset({ ...initialCommand, requestKey: createRandomId(), requestedAt: new Date().toISOString() });
    setAttempted(false);
    setPublication(null);
    setConfirmNew(false);
    publish.reset();
    preview.reset();
    find.reset();
  }

  function previewRecipients() {
    const parsed = notificationRecipientsSchema.safeParse(form.getValues("recipients"));
    if (!parsed.success) {
      void message.error(t.failure());
      return;
    }
    preview.execute({ body: { recipients: parsed.data } });
  }

  return (
    <Card title={t.compose()}>
      <Flex vertical gap="middle">
        <Typography.Paragraph type="secondary">{t.composeHelp()}</Typography.Paragraph>
        {fixedUserId && <Typography.Paragraph style={{ overflowWrap: "anywhere" }}>{t.fixedUser( { userId: fixedUserId })}</Typography.Paragraph>}
        {storageUnavailable && <Alert showIcon type="warning" message={t.storageUnavailable()} />}
        <Form component={false} layout="vertical">
          <form method="post" onSubmit={form.handleSubmit(submit)} aria-label={t.compose()}>
              <NotificationRecipientFields form={form} locked={locked} fixedUserId={fixedUserId} onChange={preview.reset} />
              <Controller control={form.control} name="category" render={({ field, fieldState }) => (
                <NotificationFormItem label={t.category()} id="notification-category" error={fieldState.error}>
                  <Select {...field} id="notification-category" disabled={locked}
                    aria-invalid={Boolean(fieldState.error)} aria-describedby="notification-category-error"
                    options={[
                      { value: "system", label: t.system() },
                      { value: "account", label: t.account() },
                      { value: "team", label: t.team() },
                    ]} />
                </NotificationFormItem>
              )} />
              <Controller control={form.control} name="content.variants.0.title" render={({ field, fieldState }) => (
                <NotificationFormItem label={t.notificationTitle()} id="notification-title" error={fieldState.error}>
                  <Input {...field} id="notification-title" disabled={locked} aria-invalid={Boolean(fieldState.error)} aria-describedby="notification-title-error" />
                </NotificationFormItem>
              )} />
              <Controller control={form.control} name="content.variants.0.body" render={({ field, fieldState }) => (
                <NotificationFormItem label={t.body()} id="notification-body" error={fieldState.error}>
                  <Input.TextArea {...field} id="notification-body" disabled={locked} rows={8}
                    aria-invalid={Boolean(fieldState.error)} aria-describedby="notification-body-error" />
                </NotificationFormItem>
              )} />
            <NotificationPublicationControls pending={pending} ready={ready} publication={publication} attempted={attempted}
              estimate={estimate} publishing={publish.isPending} previewing={preview.isPending} onPreview={previewRecipients} />
          </form>
        </Form>
        <NotificationRecipientEstimate estimate={estimate} />
        <NotificationRecovery attempted={attempted} pending={pending} requestKey={form.getValues("requestKey")}
          finding={find.isPending} notConfirmed={find.result.data === null} confirmNew={confirmNew}
          onConfirmNew={setConfirmNew} onRecover={() => find.execute({ query: { requestKey: form.getValues("requestKey") } })}
          onStartNew={startNewPublication} />
        <NotificationPublicationResult publication={publication} collectionQuery={collectionQuery} />
      </Flex>
    </Card>
  );
}

function NotificationRecovery({ attempted, pending, requestKey, finding, notConfirmed, confirmNew, onConfirmNew, onRecover, onStartNew }: {
  attempted: boolean;
  pending: boolean;
  requestKey: string;
  finding: boolean;
  notConfirmed: boolean;
  confirmNew: boolean;
  onConfirmNew: (open: boolean) => void;
  onRecover: () => void;
  onStartNew: () => void;
}) {
  const t = useMessages(clientNotificationsMessages);
  if (!attempted) {
    return null;
  }
  return <Flex vertical gap="small">
    <Typography.Paragraph type="secondary">{t.locked()} {t.recoveryHelp()}</Typography.Paragraph>
    <Typography.Text type="secondary" style={{ overflowWrap: "anywhere" }}>{t.requestKey()}: {requestKey}</Typography.Text>
    <Button disabled={pending} loading={finding} onClick={onRecover}>
      {finding ? t.working() : t.recover()}
    </Button>
    {notConfirmed && <Alert showIcon type="warning" message={t.notConfirmed()} />}
    <Button disabled={pending} onClick={() => onConfirmNew(true)}>{t.newDraft()}</Button>
    <Modal title={t.newDraftTitle()} open={confirmNew} onCancel={() => onConfirmNew(false)} onOk={onStartNew}
      okText={t.newDraft()} cancelText={t.cancel()} okButtonProps={{ disabled: pending }}>
      <Typography.Paragraph>{t.newDraftWarning()}</Typography.Paragraph>
    </Modal>
  </Flex>;
}

function NotificationPublicationResult({ publication, collectionQuery }: { publication: Publication | null; collectionQuery: URLSearchParams }) {
  const t = useMessages(clientNotificationsMessages);
  return <>{publication && <Alert showIcon type="success" role="status" message={t.published( { count: publication.recipientCount })}
          description={<Link href={`/admin/notifications/${encodeURIComponent(publication.notificationId)}${collectionQuery.size ? `?${collectionQuery}` : ""}`}>{t.inspect()}</Link>} />}</>;
}

function NotificationRecipientFields({ form, locked, fixedUserId, onChange }: {
  form: UseFormReturn<NotificationCommandInput>;
  locked: boolean;
  fixedUserId?: string;
  onChange: () => void;
}) {
  const t = useMessages(clientNotificationsMessages);
  const recipients = form.watch("recipients");
  return (
    <>
      <Controller control={form.control} name="recipients" render={({ field, fieldState }) => (
        <NotificationFormItem label={t.recipients()} id="notification-recipients" error={fieldState.error}>
          <Select id="notification-recipients" value={field.value.type}
            aria-invalid={Boolean(fieldState.error)} aria-describedby="notification-recipients-error"
            disabled={locked || Boolean(fixedUserId)} onBlur={field.onBlur} onChange={(value: string) => {
            if (value === "user") {
              field.onChange({ type: "user", userId: "" });
            } else if (value === "team") {
              field.onChange({ type: "team", teamId: "" });
            } else if (value === "all-users") {
              field.onChange({ type: "all-users" });
            }
            onChange();
          }} options={[
            { value: "user", label: t.user() },
            { value: "team", label: t.team() },
            { value: "all-users", label: t["all-users"]() },
          ]} />
        </NotificationFormItem>
      )} />
      {recipients.type === "user" && <Controller control={form.control} name="recipients.userId" render={({ field, fieldState }) => (
        <NotificationFormItem label={t.userId()} id="notification-user" error={fieldState.error}>
          <Input {...field} id="notification-user" disabled={locked} readOnly={Boolean(fixedUserId)}
            aria-invalid={Boolean(fieldState.error)} aria-describedby="notification-user-error"
            onChange={(event) => {
              field.onChange(event);
              onChange();
            }} />
        </NotificationFormItem>
      )} />}
      {recipients.type === "team" && <Controller control={form.control} name="recipients.teamId" render={({ field, fieldState }) => (
        <NotificationFormItem label={t.teamId()} id="notification-team" error={fieldState.error}>
          <Input {...field} id="notification-team" disabled={locked}
            aria-invalid={Boolean(fieldState.error)} aria-describedby="notification-team-error"
            onChange={(event) => {
              field.onChange(event);
              onChange();
            }} />
        </NotificationFormItem>
      )} />}
    </>
  );
}

function NotificationPublicationControls({ pending, ready, publication, attempted, estimate, publishing, previewing, onPreview }: {
  pending: boolean;
  ready: boolean;
  publication: Publication | null;
  attempted: boolean;
  estimate: NotificationRecipientPreview | undefined;
  publishing: boolean;
  previewing: boolean;
  onPreview: () => void;
}) {
  const t = useMessages(clientNotificationsMessages);
  return (
    <>
      <Typography.Paragraph type="secondary">{t.previewHelp()}</Typography.Paragraph>
      <Flex wrap gap="small">
        <Button htmlType="button" disabled={pending || !ready || Boolean(publication)} loading={previewing} onClick={onPreview}>{t.preview()}</Button>
        <Button type="primary" htmlType="submit" loading={publishing}
          disabled={pending || !ready || Boolean(publication) || (!attempted && !estimate) || estimate?.capacityExceeded}>
          {publishing ? t.working() : t.publish()}
        </Button>
      </Flex>
    </>
  );
}

function NotificationRecipientEstimate({ estimate }: { estimate: NotificationRecipientPreview | undefined }) {
  const t = useMessages(clientNotificationsMessages);
  const format = useFormatter();
  return <>{estimate && <Alert showIcon type={estimate.capacityExceeded ? "error" : "info"}
          message={estimate.capacityExceeded ? t.capacityExceeded() : t.previewCount( {
            count: estimate.eligibleCount,
            observedAt: format.dateTime(new Date(estimate.observedAt), { dateStyle: "medium", timeStyle: "short" }),
          })} />}</>;
}

function useNotificationDraft({ form, storageKey, fixedUserId, onStorageUnavailable, onAttemptedChange }: {
  form: UseFormReturn<NotificationCommandInput>;
  storageKey: string;
  fixedUserId?: string;
  onStorageUnavailable: (unavailable: boolean) => void;
  onAttemptedChange: (attempted: boolean) => void;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(storageKey);
      if (stored) {
        const parsed = notificationCommandSchema.safeParse(JSON.parse(stored));
        if (parsed.success && (!fixedUserId || (parsed.data.recipients.type === "user" && parsed.data.recipients.userId === fixedUserId))) {
          form.reset(parsed.data);
          onAttemptedChange(true);
        }
      }
    } catch {
      onStorageUnavailable(true);
    }
    setReady(true);
  }, [fixedUserId, form, storageKey, onStorageUnavailable, onAttemptedChange]);

  return ready;
}

function NotificationFormItem({ id, label, error, children }: {
  id: string;
  label: string;
  error?: FieldError;
  children: ReactNode;
}) {
  const t = useMessages(clientValidationMessages);
  return <Form.Item label={label} htmlFor={id} validateStatus={error ? "error" : undefined}
    help={<span id={`${id}-error`}>{error?.message ? translateValidationKey(t.format, error.message) : null}</span>}>
    {children}
  </Form.Item>;
}
