/** @aiPurpose Coordinate persistent access outcomes and confirm a ban with its full impact. */
"use client";
import { clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, App, Button, Checkbox, Flex, Form, Input, Modal, Typography } from "antd";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useState, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";

import { AUTH_REVOCATION_MAX_DELAY_MINUTES, EMAIL_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { banUserSchema, type BanUserInput, type BanUserSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-users.schema.ts";
import { banUserAction } from "@xsaas/app/generated/browser/administration.ts";
import { BanDecisionFields } from "./ban-decision-fields";
import { selectAccessFeedback, type AccessFeedback } from "./access-feedback";

/** @aiPurpose Require an explicit ban decision after reviewing irreversible consequences. @aiUsage Compose through UserAccessActions so results survive server refresh. */
export function BanUserDialog({ userId, email, impactSummary, onCompleted }: {
  userId: string;
  email: string | null;
  impactSummary: ReactNode;
  onCompleted: (feedback: AccessFeedback) => void;
}) {
  const t = useMessages(clientAdminUsersMessages);
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [emailConfirmation, setEmailConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const form = useForm<BanUserInput, unknown, BanUserSchema>({
    resolver: zodResolver(banUserSchema),
    defaultValues: { userId, internalReason: "", externalReason: undefined, sendEmail: true, alsoBlockEmail: false },
  });
  const { execute, isExecuting } = useAction(banUserAction, {
    onError: ({ error: actionError }) => {
      const text = actionError.serverError?.message || t.banError();
      setError(text);
      void message.error(text);
    },
    onSuccess: ({ data }) => {
      if (!data) {
        return;
      }
      const selected = selectAccessFeedback({ action: "ban", result: data });
      const feedback: AccessFeedback = {
        type: selected.type,
        text: t.format(selected.noticeKey),
        description: [
          t.accessBanCounts( {
            keys: data.revokedApiKeyCount, apps: data.revokedGrantCount,
            invitations: data.revokedInvitationCount, subscriptions: data.cancelledSubscriptionCount,
          }),
          data.subscriptionCancellationFailedCount > 0 ? t.accessCancellationFailed( { count: data.subscriptionCancellationFailedCount }) : "",
        ].filter(Boolean).join(" "),
      };
      void message[feedback.type](feedback.text);
      setOpen(false);
      setEmailConfirmation("");
      setError(null);
      form.reset();
      onCompleted(feedback);
    },
  });
  const sendEmail = form.watch("sendEmail") ?? true;
  const hasEmail = Boolean(email);
  const isConfirmed = emailConfirmation.trim().toLowerCase() === (email ?? "").toLowerCase();

  function submit(values: BanUserSchema) {
    if (isExecuting || (hasEmail && !isConfirmed)) {
      return;
    }
    setError(null);
    execute(values);
  }

  return (
    <>
      <Button danger htmlType="button" onClick={() => setOpen(true)}>{t.banTitle()}</Button>
      <Modal open={open} title={t.banTitle()} width={720} footer={null} onCancel={() => setOpen(false)}
        closable={!isExecuting} maskClosable={!isExecuting} keyboard={!isExecuting}>
        <Typography.Paragraph>{t.banDescription( { minutes: AUTH_REVOCATION_MAX_DELAY_MINUTES })}</Typography.Paragraph>
        {impactSummary}
        <form method="post" onSubmit={form.handleSubmit(submit)} className="mt-4">
          <Flex vertical gap="small">
            {error ? <Alert type="error" showIcon message={error} /> : null}
            <BanDecisionFields control={form.control} idPrefix="ban" sendEmail={sendEmail} hasEmail={hasEmail} disabled={isExecuting}
              internalReasonPlaceholder={t.banInternalPlaceholder()} externalReasonPlaceholder={t.banExternalPlaceholder()}
              sendEmailLabel={t.banSendEmail()} sendEmailDescription={t.banSendEmailDescription()} />
            <Controller control={form.control} name="alsoBlockEmail" render={({ field }) => (
              <Form.Item extra={t.alsoBlockEmailDescription()}>
                <Checkbox name={field.name} ref={field.ref} checked={field.value ?? false} disabled={isExecuting || !hasEmail}
                  onBlur={field.onBlur} onChange={(event) => field.onChange(event.target.checked)}>{t.alsoBlockEmail()}</Checkbox>
              </Form.Item>
            )} />
            {hasEmail ? (
              <Form.Item htmlFor="ban-confirm-email" layout="vertical" label={t.confirmEmail.rich( {
                email: email ?? "", address: (chunks) => <span className="font-mono">{chunks}</span>,
              })}>
                <Input id="ban-confirm-email" autoComplete="off" maxLength={EMAIL_MAX_LENGTH} disabled={isExecuting}
                  value={emailConfirmation} onChange={(event) => setEmailConfirmation(event.target.value)} />
              </Form.Item>
            ) : null}
            <Flex justify="end" gap="small">
              <Button htmlType="button" disabled={isExecuting} onClick={() => setOpen(false)}>{t.cancel()}</Button>
              <Button htmlType="submit" type="primary" danger loading={isExecuting} disabled={hasEmail && !isConfirmed}>
                {isExecuting ? t.banning() : t.banConfirm()}
              </Button>
            </Flex>
          </Flex>
        </form>
      </Modal>
    </>
  );
}
