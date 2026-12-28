/** @aiPurpose Persist and explicitly replay one original Checkout association command without rotating unknown identity. */
"use client";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientAdminBillingCommerceConsolecheckoutRecoveryMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, type UseFormReturn } from "react-hook-form";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { Alert, Button, Form, Input, Space, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { BAN_REASON_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import type { CheckoutLinkRecoveryResult, CheckoutRecoveryLookup } from "@xsaas/saas-server/modules/billing/commerce/recovery/contracts.ts";
import { checkoutRecoveryReasonSchema } from "@xsaas/saas-server/modules/billing/schemas/billing-checkout-recovery.ts";
import { beginCheckoutRecoveryAttempt, prepareCheckoutRecoveryDraft, readCheckoutRecoveryDraft, sameCheckoutRecoveryDraft, type CheckoutRecoveryDraftRead, type SavedCheckoutRecoveryDraft } from "@xsaas/saas-server/modules/administration/billing/checkout-recovery/draft.ts";
import { recoverCheckoutLinkAction } from "@xsaas/app/generated/browser/admin-billing.ts";

/** @aiPurpose Retain the original recovery command until its matching receipt arrives. @aiUsage Purchase recovery supplies the verified Session and refreshes local evidence after recovery. */
export function CheckoutLinkRecoveryForm({ lookup, staffUserId, verifiedSessionId, onRecovered }: {
  lookup: CheckoutRecoveryLookup; staffUserId: string; verifiedSessionId: string | null;
  onRecovered: (receipt: CheckoutLinkRecoveryResult) => Promise<void>;
}) {
  const t = useMessages(clientAdminBillingCommerceConsolecheckoutRecoveryMessages);
  const [draft, setDraft] = useState<CheckoutRecoveryDraftRead | null>(null);
  const [receipt, setReceipt] = useState<CheckoutLinkRecoveryResult | null>(null);
  const [status, setStatus] = useState("idle");
  const inFlight = useRef(false);
  const action = useAction(recoverCheckoutLinkAction);
  const form = useForm<{ reason: string }>({ resolver: zodResolver(checkoutRecoveryReasonSchema), defaultValues: { reason: "" } });
  const { reset } = form;
  useEffect(() => {
    const loaded = loadDraft({ lookup, staffUserId });
    setDraft(loaded);
    setStatus(loaded.kind === "saved" && loaded.attemptId ? "unknown" : "idle");
    if (loaded.kind === "saved") {
      reset({ reason: loaded.command.reason });
    }
  }, [lookup, staffUserId, reset]);
  const saved = draft?.kind === "saved" ? draft : null;
  async function dispatch(expected: SavedCheckoutRecoveryDraft) {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    let sent: CheckoutRecoveryDraftRead;
    try {
      sent = beginCheckoutRecoveryAttempt({ ...storageFor({ lookup, staffUserId }), expected, attemptId: createRandomId() });
    } catch {
      sent = { kind: "unavailable" };
    }
    setDraft(sent);
    if (sent.kind !== "saved") {
      inFlight.current = false;
      return;
    }
    setStatus("pending");
    setReceipt(null);
    try {
      const response = await action.executeAsync(sent.command);
      const current = loadDraft({ lookup, staffUserId });
      if (!sameCheckoutRecoveryDraft({ current, expected: sent })) {
        setDraft(current);
        setStatus("unknown");
        return;
      }
      const result = response?.data;
      if (!result || result.purchaseId !== sent.command.purchaseId || result.sessionId !== sent.command.sessionId || result.requestKey !== sent.command.requestKey) {
        setStatus(response?.serverError?.code ?? "unknown");
        return;
      }
      setReceipt(result);
      setStatus("succeeded");
      await onRecovered(result);
    } catch {
      setStatus("unknown");
    } finally {
      inFlight.current = false;
    }
  }
  async function submit({ reason }: { reason: string }) {
    if (inFlight.current) {
      return;
    }
    let prepared: CheckoutRecoveryDraftRead;
    try {
      prepared = prepareCheckoutRecoveryDraft({ ...storageFor({ lookup, staffUserId }), command: {
        ...lookup, sessionId: verifiedSessionId ?? "", reason, requestKey: createRandomId(),
      } });
    } catch {
      prepared = { kind: "unavailable" };
    }
    setDraft(prepared);
    if (prepared.kind === "saved") {
      reset({ reason: prepared.command.reason });
      await dispatch(prepared);
    }
  }
  if (draft?.kind === "empty" && !verifiedSessionId) {
    return <Alert type="info" showIcon message={t.verifiedOnly()} />;
  }
  return <form method="post" aria-label={t.recover()} data-checkout-recovery-command={draft?.kind ?? "loading"} data-checkout-recovery-outcome={status}
    onSubmit={form.handleSubmit((input) => saved ? dispatch(saved) : submit(input))}>
    <Space direction="vertical" className="w-full" size="middle">
      <CheckoutRecoveryDraftDetails draft={draft} />
      <CheckoutRecoveryReasonField form={form} disabled={!draft || draft.kind !== "empty" || action.isExecuting} />
      <CheckoutRecoverySubmit draft={draft} executing={action.isExecuting} recorded={Boolean(receipt)} verifiedSessionId={verifiedSessionId} />
      <CheckoutRecoveryFeedback status={status} receipt={receipt} />
    </Space>
  </form>;
}

function CheckoutRecoveryDraftDetails({ draft }: { draft: CheckoutRecoveryDraftRead | null }) {
  const t = useMessages(clientAdminBillingCommerceConsolecheckoutRecoveryMessages);
  return <>
    {(draft?.kind === "invalid" || draft?.kind === "unavailable") && <Alert type="error" showIcon message={t.storageBlocked()} />}
    {draft?.kind === "saved" && <SavedCheckoutCommand draft={draft} />}
  </>;
}

function SavedCheckoutCommand({ draft }: { draft: SavedCheckoutRecoveryDraft }) {
  const t = useMessages(clientAdminBillingCommerceConsolecheckoutRecoveryMessages);
  return <Alert type="info" showIcon message={t.savedCommand()} description={<Space direction="vertical">
    <Typography.Text>{t.sessionId()}: {draft.command.sessionId}</Typography.Text>
    <Typography.Text>{t.requestKey()}: <Typography.Text copyable>{draft.command.requestKey}</Typography.Text></Typography.Text>
    <Typography.Text>{t.reasonLabel()}: {draft.command.reason}</Typography.Text>
  </Space>} />;
}

function storageFor({ lookup, staffUserId }: { lookup: CheckoutRecoveryLookup; staffUserId: string }) {
  return { scope: { installation: window.location.origin, staffUserId, ...lookup }, storage: window.sessionStorage };
}

function loadDraft(input: { lookup: CheckoutRecoveryLookup; staffUserId: string }): CheckoutRecoveryDraftRead {
  try {
    return readCheckoutRecoveryDraft(storageFor(input));
  } catch {
    return { kind: "unavailable" };
  }
}

function CheckoutRecoveryReasonField({ form, disabled }: { form: UseFormReturn<{ reason: string }>; disabled: boolean }) {
  const t = useMessages(clientAdminBillingCommerceConsolecheckoutRecoveryMessages);
  return (
    <Form component={false} layout="vertical">
      <Controller control={form.control} name="reason" render={({ field, fieldState }) => <Form.Item label={t.reasonLabel()} htmlFor="checkout-link-recovery-reason" validateStatus={fieldState.invalid ? "error" : undefined} help={fieldState.invalid ? t.reasonRequired() : undefined} required>
        <Input.TextArea {...field} id="checkout-link-recovery-reason" maxLength={BAN_REASON_MAX_LENGTH} rows={2} disabled={disabled} />
      </Form.Item>} />
    </Form>
  );
}

function CheckoutRecoverySubmit({ draft, executing, recorded, verifiedSessionId }: {
  draft: CheckoutRecoveryDraftRead | null; executing: boolean; recorded: boolean; verifiedSessionId: string | null;
}) {
  const t = useMessages(clientAdminBillingCommerceConsolecheckoutRecoveryMessages);
  return (
    <Button type="primary" htmlType="submit" loading={executing} disabled={!draft || executing || recorded || (draft.kind !== "saved" && (draft.kind !== "empty" || !verifiedSessionId))}>{t.format(draft?.kind === "saved" ? "replay" : "recover")}</Button>
  );
}

function CheckoutRecoveryFeedback({ status, receipt }: { status: string; receipt: CheckoutLinkRecoveryResult | null }) {
  const t = useMessages(clientAdminBillingCommerceConsolecheckoutRecoveryMessages);
  return <>
    {status !== "idle" && status !== "pending" && status !== "succeeded" && <Alert type="warning" showIcon message={t.unknown()} description={t.failureCode( { code: status })} />}
    {receipt && <Alert type="success" showIcon message={t.recorded()} description={<Space direction="vertical"><Typography.Text copyable>{receipt.sessionId}</Typography.Text><Typography.Text>{t.format(receipt.replayed ? "replayed" : "firstResult")}</Typography.Text><Typography.Text>{t.paymentIndependent()}</Typography.Text></Space>} />}
  </>;
}
