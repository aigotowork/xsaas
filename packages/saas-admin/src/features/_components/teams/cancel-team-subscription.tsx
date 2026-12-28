/** @aiPurpose Confirm staff subscription cancellation with invoice/member impact and retained results. */
"use client";
import { clientAdminTeamsMessages, clientAdminUsersMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, App, Button, Form, Input, Modal, Space } from "antd";
import { useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";

import { BAN_REASON_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import type { TeamOpenInvoices } from "@xsaas/saas-server/modules/administration/team-billing-admin/index.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { cancelTeamSubscriptionSchema, type CancelTeamSubscriptionSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-teams.schema.ts";
import { formatPrice } from "@xsaas/saas-server/runtime/utils/formatting/format-price.ts";
import { adminCancelTeamSubscriptionAction as cancelTeamSubscriptionAction } from "@xsaas/app/generated/browser/admin-teams.ts";

/** @aiPurpose Confirm staff subscription cancellation with invoice/member impact and retained results. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CancelTeamSubscription({ teamId, subscriptionStatus, memberCount, openInvoices }: {
  teamId: string;
  subscriptionStatus: string | null;
  memberCount: number;
  openInvoices: TeamOpenInvoices;
}) {
  const t = useMessages(clientAdminTeamsMessages);
  const tValidation = useMessages(clientValidationMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const reasonId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [succeeded, setSucceeded] = useState(false);
  const form = useForm<CancelTeamSubscriptionSchema>({ resolver: zodResolver(cancelTeamSubscriptionSchema), defaultValues: { teamId, reason: "" } });
  const { execute, isExecuting } = useAction(cancelTeamSubscriptionAction, {
    onError: ({ error: actionError }) => {
      const text = actionError.serverError?.message || t.toastCancelError();
      setError(text);
      void message.error(text);
    },
    onSuccess: () => {
      void message.success(t.toastCancelSuccess());
      setSucceeded(true);
      setError(null);
      setIsOpen(false);
      form.reset({ teamId, reason: "" });
      router.refresh();
    },
  });
  return <Space direction="vertical" size="middle" style={{ width: "100%" }}>
    {succeeded ? <Alert type="success" showIcon message={t.toastCancelSuccess()} /> : null}
    <Button danger onClick={() => setIsOpen(true)}>{t.cancelSubscription()}</Button>
    <Modal open={isOpen} title={t.cancelSubscriptionTitle()} onCancel={() => setIsOpen(false)} footer={null} closable={!isExecuting} maskClosable={!isExecuting} keyboard={!isExecuting}>
      <Space direction="vertical" size="middle" style={{ width: "100%" }}>
        <p>{t.cancelSubscriptionDescription()}</p>
        <CancellationImpact subscriptionStatus={subscriptionStatus} memberCount={memberCount} openInvoices={openInvoices} />
        {error ? <Alert type="error" showIcon message={error} /> : null}
        <form method="post" onSubmit={form.handleSubmit((values) => { setError(null); execute({ params: { teamId: values.teamId }, body: { reason: values.reason } }); })}>
          <Controller control={form.control} name="reason" render={({ field, fieldState }) => <Form.Item label={t.reason()} htmlFor={reasonId} extra={t.reasonDescription()} validateStatus={fieldState.invalid ? "error" : undefined} help={fieldState.invalid ? <span id={`${reasonId}-error`}>{translateValidationKey(tValidation.format, fieldState.error?.message)}</span> : undefined}>
            <Input.TextArea {...field} id={reasonId} aria-invalid={fieldState.invalid} aria-describedby={fieldState.invalid ? `${reasonId}-error` : undefined} maxLength={BAN_REASON_MAX_LENGTH} placeholder={t.reasonPlaceholder()} rows={3} disabled={isExecuting} />
          </Form.Item>} />
          <div className="flex justify-end gap-2">
            <Button disabled={isExecuting} onClick={() => setIsOpen(false)}>{t.keepSubscription()}</Button>
            <Button danger type="primary" htmlType="submit" loading={isExecuting}>{t.format(isExecuting ? "cancelling" : "cancelSubscription")}</Button>
          </div>
        </form>
      </Space>
    </Modal>
  </Space>;
}

function CancellationImpact({ subscriptionStatus, memberCount, openInvoices }: { subscriptionStatus: string | null; memberCount: number; openInvoices: TeamOpenInvoices }) {
  const t = useMessages(clientAdminTeamsMessages);
  const tUsers = useMessages(clientAdminUsersMessages);
  const locale = useLocale();
  return (
    <Alert type="warning" showIcon message={t.billingTitle()} description={<ul className="list-disc pl-5">
      <li>{t.currentStatus.rich( { status: (chunks) => <span>{chunks}</span>, value: subscriptionStatus === null ? t.unknown() : tUsers.subscriptionStatus( { status: subscriptionStatus }) })}</li>
      <li>{t.cancelMembersWarning( { count: memberCount })}</li>
      {openInvoices.count > 0 && openInvoices.currency ? <li>{t.cancelInvoicesWarning( { amount: formatPrice({ amount: openInvoices.totalAmount, currency: openInvoices.currency, locale }), count: openInvoices.count })}</li> : null}
      <li>{t.cancelHistoryNotice()}</li>
    </ul>} />
  );
}
