/** @aiPurpose Add registration restrictions with a pattern-bound preview of existing accounts. */
"use client";
import { clientAdminBlockedEmailsMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, App, Button, Flex, Form, Input, Modal, Typography } from "antd";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { ADMIN_USERS_PATH, BLOCKED_EMAIL_PATTERN_MAX_LENGTH, BLOCKED_EMAIL_REASON_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { createBlockedEmailSchema, type CreateBlockedEmailSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-blocked-emails.schema.ts";
import { buildUserEmailFilter, parseEmailPattern } from "@xsaas/saas-server/modules/identity/auth/registration-pattern.ts";
import { countMatchingUsersAction, createBlockedEmailAction } from "@xsaas/app/generated/browser/administration.ts";

const EMPTY_FORM: CreateBlockedEmailSchema = { pattern: "", reason: undefined };

interface MatchPreview {
  count: number;
  emailFilter: string;
}

/** @aiPurpose Create one registration rule without changing existing accounts. @aiUsage Reload and retain the success result in the containing list through onAdded. */
export function AddBlockedEmailDialog({ onAdded }: { onAdded: () => void }) {
  const t = useMessages(clientAdminBlockedEmailsMessages);
  const validation = useMessages(clientValidationMessages);
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<MatchPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewPending, setPreviewPending] = useState(false);
  const previewVersion = useRef(0);
  const form = useForm<CreateBlockedEmailSchema>({ resolver: zodResolver(createBlockedEmailSchema), defaultValues: EMPTY_FORM });
  const { executeAsync: countMatches } = useAction(countMatchingUsersAction);
  const { execute: create, isExecuting } = useAction(createBlockedEmailAction, {
    onError: ({ error: actionError }) => {
      const text = actionError.serverError?.message || t.addError();
      setError(text);
      void message.error(text);
    },
    onSuccess: ({ data }) => {
      if (!data) {
        return;
      }
      void message.success(t.addedToast());
      form.reset(EMPTY_FORM);
      invalidatePreview();
      setError(null);
      setOpen(false);
      onAdded();
    },
  });

  function invalidatePreview() {
    previewVersion.current += 1;
    setPreview(null);
    setPreviewError(null);
    setPreviewPending(false);
  }

  async function previewMatches() {
    invalidatePreview();
    const version = previewVersion.current;
    const pattern = form.getValues("pattern");
    const parsed = parseEmailPattern(pattern);
    if (!parsed || !(await form.trigger("pattern")) || version !== previewVersion.current) {
      return;
    }
    setPreviewPending(true);
    const result = await countMatches({ pattern }).catch(() => undefined);
    // A response for an edited or closed form must never describe its new pattern.
    if (version !== previewVersion.current) {
      return;
    }
    setPreviewPending(false);
    if (result?.data) {
      setPreview({ count: result.data.count, emailFilter: buildUserEmailFilter(parsed) });
    } else {
      setPreviewError(result?.serverError?.message || t.previewError());
    }
  }

  function submit(values: CreateBlockedEmailSchema) {
    if (isExecuting) {
      return;
    }
    setError(null);
    create(values);
  }

  function close() {
    invalidatePreview();
    setOpen(false);
  }

  return (
    <>
      <Button type="primary" htmlType="button" onClick={() => setOpen(true)}>{t.blockAddress()}</Button>
      <Modal
        open={open}
        title={t.addTitle()}
        onCancel={close}
        footer={null}
        closable={!isExecuting}
        maskClosable={!isExecuting}
        keyboard={!isExecuting}
      >
        <Typography.Paragraph>{t.addDescription()}</Typography.Paragraph>
        <form method="post" onSubmit={form.handleSubmit(submit)}>
          <Flex vertical gap="small">
            {error ? <Alert type="error" showIcon message={error} /> : null}
            <Controller control={form.control} name="pattern" render={({ field, fieldState }) => (
              <Form.Item label={t.pattern()} htmlFor="blocked-pattern" layout="vertical" required
                validateStatus={fieldState.error ? "error" : undefined}
                help={translateValidationKey(validation.format, fieldState.error?.message)}
                extra={t.patternHelp.rich( {
                  email: (chunks) => <code>{chunks}</code>,
                  domain: (chunks) => <code>{chunks}</code>,
                  suffix: (chunks) => <code>{chunks}</code>,
                })}>
                {/* oxlint-disable-next-line project/no-hardcoded-ui-copy -- This literal demonstrates the parser's wildcard/domain syntax; translating it would change the example pattern. */}
                <Input {...field} id="blocked-pattern" placeholder="*@example.com" maxLength={BLOCKED_EMAIL_PATTERN_MAX_LENGTH}
                  disabled={isExecuting} aria-invalid={Boolean(fieldState.error)}
                  onChange={(event) => { invalidatePreview(); field.onChange(event); }}
                  onBlur={() => { field.onBlur(); void previewMatches(); }} />
              </Form.Item>
            )} />
            <BlockedEmailPreview preview={preview} previewPending={previewPending} previewError={previewError} />
            <Controller control={form.control} name="reason" render={({ field, fieldState }) => (
              <Form.Item label={t.optionalReason()} htmlFor="blocked-reason" layout="vertical"
                validateStatus={fieldState.error ? "error" : undefined}
                help={translateValidationKey(validation.format, fieldState.error?.message)} extra={t.reasonHelp()}>
                <Input.TextArea {...field} id="blocked-reason" value={field.value ?? ""} rows={2}
                  maxLength={BLOCKED_EMAIL_REASON_MAX_LENGTH} disabled={isExecuting} placeholder={t.reasonPlaceholder()}
                  aria-invalid={Boolean(fieldState.error)} />
              </Form.Item>
            )} />
            <Flex justify="end" gap="small">
              <Button htmlType="button" disabled={isExecuting} onClick={close}>{t.cancel()}</Button>
              <Button htmlType="submit" type="primary" loading={isExecuting}>{isExecuting ? t.adding() : t.add()}</Button>
            </Flex>
          </Flex>
        </form>
      </Modal>
    </>
  );
}

function BlockedEmailPreview({ preview, previewPending, previewError }: { preview: MatchPreview | null; previewPending: boolean; previewError: string | null }) {
  const t = useMessages(clientAdminBlockedEmailsMessages);
  return (
    <div aria-live="polite">
      {previewPending ? <Typography.Paragraph>{t.previewLoading()}</Typography.Paragraph> : null}
      {previewError ? <Alert type="warning" showIcon message={previewError} /> : null}
      {preview ? (
        <Alert type="info" showIcon message={preview.count === 0 ? t.noMatches() : t.matchPreview.rich( {
          count: preview.count,
          review: (chunks) => <Link href={`${ADMIN_USERS_PATH}?email=${encodeURIComponent(preview.emailFilter)}`} className="underline">{chunks}</Link>,
        })} />
      ) : null}
    </div>
  );
}
