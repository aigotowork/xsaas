/** @aiPurpose Restore account access while disclosing everything that an unban leaves revoked. */
"use client";
import { clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, App, Button, Flex, Modal, Typography } from "antd";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { useMessages } from "@xsaas/i18n/client.ts";
import { unbanUserSchema, type UnbanUserInput, type UnbanUserSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-users.schema.ts";
import { unbanUserAction } from "@xsaas/app/generated/browser/administration.ts";
import { BanDecisionFields } from "./ban-decision-fields";
import { selectAccessFeedback, type AccessFeedback } from "./access-feedback";

/** @aiPurpose Confirm restoration without suggesting integrations or billing return. @aiUsage Pass the latest ban's cancelled subscription count and retain outcomes through onCompleted. */
export function UnbanUserDialog({ userId, email, cancelledSubscriptionCount, onCompleted }: {
  userId: string;
  email: string | null;
  cancelledSubscriptionCount: number;
  onCompleted: (feedback: AccessFeedback) => void;
}) {
  const t = useMessages(clientAdminUsersMessages);
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<UnbanUserInput, unknown, UnbanUserSchema>({
    resolver: zodResolver(unbanUserSchema),
    defaultValues: { userId, internalReason: "", externalReason: undefined, sendEmail: true },
  });
  const { execute, isExecuting } = useAction(unbanUserAction, {
    onError: ({ error: actionError }) => {
      const text = actionError.serverError?.message || t.unbanError();
      setError(text);
      void message.error(text);
    },
    onSuccess: ({ data }) => {
      if (!data) {
        return;
      }
      const selected = selectAccessFeedback({ action: "unban", result: data });
      const feedback: AccessFeedback = { type: selected.type, text: t.format(selected.noticeKey), description: t.unbanRestoresSignIn() };
      void message[feedback.type](feedback.text);
      setOpen(false);
      setError(null);
      form.reset();
      onCompleted(feedback);
    },
  });
  const sendEmail = form.watch("sendEmail") ?? true;
  const hasEmail = Boolean(email);

  function submit(values: UnbanUserSchema) {
    if (isExecuting) {
      return;
    }
    setError(null);
    execute(values);
  }

  return (
    <>
      <Button htmlType="button" onClick={() => setOpen(true)}>{t.unbanTitle()}</Button>
      <Modal open={open} title={t.unbanTitle()} width={720} footer={null} onCancel={() => setOpen(false)}
        closable={!isExecuting} maskClosable={!isExecuting} keyboard={!isExecuting}>
        <Typography.Paragraph>{t.unbanDescription()}</Typography.Paragraph>
        <NotRestoredList cancelledSubscriptionCount={cancelledSubscriptionCount} />
        <form method="post" onSubmit={form.handleSubmit(submit)} className="mt-4">
          <Flex vertical gap="small">
            {error ? <Alert type="error" showIcon message={error} /> : null}
            <BanDecisionFields control={form.control} idPrefix="unban" sendEmail={sendEmail} hasEmail={hasEmail} disabled={isExecuting}
              internalReasonPlaceholder={t.unbanInternalPlaceholder()} externalReasonPlaceholder={t.unbanExternalPlaceholder()}
              sendEmailLabel={t.unbanSendEmail()} sendEmailDescription={t.unbanSendEmailDescription()} />
            <Flex justify="end" gap="small">
              <Button htmlType="button" disabled={isExecuting} onClick={() => setOpen(false)}>{t.cancel()}</Button>
              <Button htmlType="submit" type="primary" loading={isExecuting}>{isExecuting ? t.unbanning() : t.unbanTitle()}</Button>
            </Flex>
          </Flex>
        </form>
      </Modal>
    </>
  );
}

function NotRestoredList({ cancelledSubscriptionCount }: { cancelledSubscriptionCount: number }) {
  const t = useMessages(clientAdminUsersMessages);
  return (
    <Alert type="info" showIcon message={t.unbanRestoresSignIn()} description={
      <ul className="m-0 list-disc space-y-1 pl-5">
        <li>{t.unbanApiKeys()}</li>
        <li>{t.unbanOAuth()}</li>
        <li>{t.unbanInvitations()}</li>
        <li>{t.unbanMemberships()}</li>
        {cancelledSubscriptionCount > 0 ? <li>{t.unbanSubscriptions( { count: cancelledSubscriptionCount })}</li> : null}
        <li>{t.accessUnbanCustomer()}</li>
        <li>{t.unbanTrial()}</li>
      </ul>
    } />
  );
}
