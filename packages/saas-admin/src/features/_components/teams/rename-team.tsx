"use client";
import { clientAdminTeamsMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, App, Button, Form, Input, Modal } from "antd";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { TEAM_NAME_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { setTeamNameSchema, type SetTeamNameSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-teams.schema.ts";
import { setTeamNameAction } from "@xsaas/app/generated/browser/administration.ts";

// Keep the slug stable: outstanding invitations already refer to it.
/** @aiPurpose Render rename team within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function RenameTeam({ teamId, currentName }: { teamId: string; currentName: string }) {
  const t = useMessages(clientAdminTeamsMessages);
  const tValidation = useMessages(clientValidationMessages);
  const { message } = App.useApp();
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const form = useForm<SetTeamNameSchema>({ resolver: zodResolver(setTeamNameSchema), defaultValues: { teamId, name: currentName } });
  const { execute, isExecuting } = useAction(setTeamNameAction, {
    onSuccess: () => {
      void message.success(t.toastRenameSuccess());
      setError(null);
      setIsEditing(false);
      router.refresh();
    },
    onError: ({ error: actionError }) => {
      const text = actionError.serverError?.message || t.toastRenameError();
      setError(text);
      void message.error(text);
    },
  });
  return <>
    <Button onClick={() => { form.reset({ teamId, name: currentName }); setError(null); setIsEditing(true); }}>{t.rename()}</Button>
    <Modal title={t.rename()} open={isEditing} onCancel={() => setIsEditing(false)} footer={null} closable={!isExecuting} maskClosable={!isExecuting} keyboard={!isExecuting}>
      <form method="post" onSubmit={form.handleSubmit((values) => { setError(null); execute(values); })}>
        {error ? <Alert type="error" showIcon message={error} /> : null}
        <Controller control={form.control} name="name" render={({ field, fieldState }) => <Form.Item label={t.teamName()} htmlFor="admin-team-name" validateStatus={fieldState.invalid ? "error" : undefined} help={translateValidationKey(tValidation.format, fieldState.error?.message)}>
          <Input {...field} id="admin-team-name" aria-invalid={fieldState.invalid} maxLength={TEAM_NAME_MAX_LENGTH} disabled={isExecuting} />
        </Form.Item>} />
        <div className="flex justify-end gap-2">
          <Button disabled={isExecuting} onClick={() => setIsEditing(false)}>{t.cancel()}</Button>
          <Button type="primary" htmlType="submit" loading={isExecuting}>{t.saveName()}</Button>
        </div>
      </form>
    </Modal>
  </>;
}
