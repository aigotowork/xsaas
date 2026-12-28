/** @aiPurpose Persist original staff issuance before dispatch and reconcile it explicitly after unknown outcomes. */
"use client";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientPromotionAdminMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm, type UseFormReturn } from "react-hook-form";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { ProTable } from "@ant-design/pro-components";
import { Alert, App, Button, Form, Input, Space, Tag, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { adminPromotionCodeBatchCreateSchema, adminPromotionCodeBatchTermsSchema, type AdminPromotionCodeBatchInput } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { PromotionCode, PromotionCodeBatchReceipt } from "@xsaas/saas-server/modules/promotion/codes/contracts.ts";
import { promotionCodeBatchReplayFailure } from "@xsaas/saas-server/modules/promotion/codes/policy.ts";
import { promotionUtcInputValue } from "@xsaas/saas-server/modules/administration/promotion/forms.ts";
import { MAX_PROMOTION_CODE_BATCH_SIZE, MAX_PROMOTION_CODE_LABEL_LENGTH } from "@xsaas/saas-server/modules/promotion/schemas/code.ts";
import { activeIssuanceCommand, clearReconciledIssuanceDraft, prepareIssuanceDraft, readIssuanceDraft, sameIssuanceDraft, updateIssuanceDraft, type IssuanceDraftRead, type SavedIssuanceDraft } from "@xsaas/saas-server/modules/administration/promotion/code-issuance-draft.ts";
import { createPromotionCodeBatchAction, listPromotionCodeBatchesAction, listPromotionCodesAction } from "@xsaas/app/generated/browser/admin-promotions.ts";
import { PromotionField } from "./fields";

type BatchTerms = z.output<typeof adminPromotionCodeBatchTermsSchema>;

/** @aiPurpose Keep original dates, key and body across close/reopen and refresh. @aiUsage Loading storage never dispatches; exact lookup is read-only, replay is an explicit staff mutation. */
export function CodeBatchForm({ initialCampaignId, staffUserId, onCreated }: {
  initialCampaignId: string; staffUserId: string; onCreated: (receipt: PromotionCodeBatchReceipt) => void;
}) {
  const t = useMessages(clientPromotionAdminMessages);
  const { message } = App.useApp();
  const inFlight = useRef(false);
  const [receipt, setReceipt] = useState<PromotionCodeBatchReceipt | null>(null);
  const [receiptKey, setReceiptKey] = useState("");
  const [outcome, setOutcome] = useState("none");
  const form = useForm<BatchTerms>({ resolver: zodResolver(adminPromotionCodeBatchTermsSchema), defaultValues: {
    campaignId: initialCampaignId, ruleKey: "", label: "", count: 1, batchMaximumClaims: 1, maximumClaims: 1, maximumUserClaims: 1, startsAt: Date.now(), endsAt: Date.now() + 86400000,
  } });
  const { reset } = form;
  const { editingCorrection, setEditingCorrection, draft, setDraft, lookupKey, setLookupKey, saved } = useIssuanceDraft({ staffUserId, reset });
  const action = useAction(createPromotionCodeBatchAction);
  const listBatches = useAction(listPromotionCodeBatchesAction);
  const listCodes = useAction(listPromotionCodesAction);
  const busy = action.isExecuting || listBatches.isExecuting || listCodes.isExecuting;
  function accept({ value, requestKey }: { value: PromotionCodeBatchReceipt; requestKey: string }) {
    setReceipt(value);
    setReceiptKey(requestKey);
    setOutcome("reconciled");
    onCreated(value);
  }
  function transition({ expected, event }: { expected: SavedIssuanceDraft; event: Parameters<typeof updateIssuanceDraft>[0]["event"] }): ReturnType<typeof updateIssuanceDraft> {
    try {
      return updateIssuanceDraft({ ...storageForStaff(staffUserId), expected, event });
    } catch {
      return { applied: false, state: { kind: "unavailable" } };
    }
  }
  async function dispatch(expected: SavedIssuanceDraft) {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    const started = transition({ expected, event: { kind: "dispatch", attemptId: createRandomId() } });
    setDraft(started.state);
    if (!started.applied || started.state.kind !== "saved") {
      inFlight.current = false;
      setOutcome("unknown");
      return;
    }
    const sent = started.state;
    const command = activeIssuanceCommand(sent);
    setReceipt(null);
    setOutcome("pending");
    try {
      const result = await action.executeAsync(command);
      const current = readForStaff(staffUserId);
      if (!sameIssuanceDraft({ current, expected: sent })) {
        setDraft(current);
        setOutcome("unknown");
        return;
      }
      if (result?.data?.ok) {
        accept({ value: result.data.value, requestKey: command.requestKey });
        void message.success(t.saved());
      } else {
        const code = result?.data && !result.data.ok ? result.data.error.code : "unknown";
        let recorded = transition({ expected: sent, event: { kind: "refusal", code } });
        if (!recorded.applied) {
          recorded = transition({ expected: sent, event: { kind: "unknown" } });
        }
        setDraft(recorded.state);
        setOutcome(code);
        void message.error(t.refused( { code }));
      }
    } catch {
      const recorded = transition({ expected: sent, event: { kind: "unknown" } });
      setDraft(recorded.state);
      setOutcome("unknown");
      void message.error(t.issuanceUnknown());
    } finally {
      inFlight.current = false;
    }
  }
  async function submit(terms: BatchTerms) {
    if (inFlight.current) {
      return;
    }
    let prepared: IssuanceDraftRead;
    try {
      if (editingCorrection && saved) {
        const corrected = transition({ expected: saved, event: { kind: "correction", command: { ...terms, requestKey: saved.command.requestKey } } });
        prepared = corrected.state;
        if (!corrected.applied) {
          setDraft(prepared);
          return;
        }
      } else {
        prepared = prepareIssuanceDraft({ ...storageForStaff(staffUserId), command: { ...terms, requestKey: createRandomId() } });
      }
    } catch {
      prepared = { kind: "unavailable" };
    }
    setDraft(prepared);
    if (prepared.kind === "saved") {
      const { requestKey, ...originalTerms } = activeIssuanceCommand(prepared);
      reset(originalTerms);
      setLookupKey(requestKey);
      setEditingCorrection(false);
      await dispatch(prepared);
    }
  }
  function correctRefused() {
    if (saved?.phase !== "refused" || inFlight.current) {
      return;
    }
    const { requestKey: __key, ...terms } = activeIssuanceCommand(saved);
    reset(terms);
    setEditingCorrection(true);
  }
  async function lookup() {
    if (inFlight.current) {
      return;
    }
    setReceipt(null);
    setOutcome("reading");
    try {
      const batches = await listBatches.executeAsync({ requestKey: lookupKey });
      const batch = batches?.data?.items[0];
      if (!batch) {
        setOutcome(batches?.data ? "absent" : "unknown");
        return;
      }
      const codes = await listCodes.executeAsync({ batchId: batch.batchId, page: { limit: MAX_PROMOTION_CODE_BATCH_SIZE } });
      if (!codes?.data || codes.data.nextCursor !== null || codes.data.items.length !== batch.count) {
        setOutcome("not_ready");
        return;
      }
      const value = { batch, codes: codes.data.items };
      const comparison = promotionCodeBatchReplayFailure({ command: saved ? activeIssuanceCommand(saved) : { ...form.getValues(), requestKey: lookupKey }, receipt: value });
      if (comparison?.code === "not_ready") {
        setOutcome("not_ready");
        return;
      }
      accept({ value, requestKey: lookupKey });
    } catch {
      setOutcome("unknown");
      void message.error(t.issuanceUnknown());
    }
  }
  function startNew() {
    if (!saved || !receipt || receiptKey !== saved.command.requestKey) {
      return;
    }
    let cleared: IssuanceDraftRead;
    try {
      cleared = clearReconciledIssuanceDraft({ ...storageForStaff(staffUserId), expected: saved });
    } catch {
      cleared = { kind: "unavailable" };
    }
    setDraft(cleared);
    if (cleared.kind === "empty") {
      setReceipt(null);
      setLookupKey("");
      setOutcome("none");
    }
  }
  return <Space direction="vertical" size="middle" className="w-full" data-promotion-issuance-state={draft?.kind ?? "loading"} data-promotion-issuance-phase={saved?.phase}>
    <Alert type="info" showIcon message={t.issuanceHelp()} />
    <IssuanceDraftNotice draft={draft} />
    <IssuanceTermsForm form={form} draft={draft} busy={busy} editingCorrection={editingCorrection} creating={action.isExecuting} status={action.status} outcome={outcome} input={action.input} onSubmit={submit} />
    <IssuanceRecoveryControls saved={saved} busy={busy} editingCorrection={editingCorrection} lookupKey={lookupKey}
      creating={action.isExecuting} reading={listBatches.isExecuting || listCodes.isExecuting} reconciled={Boolean(saved && receipt && receiptKey === saved.command.requestKey)}
      onLookupKey={setLookupKey} onRead={() => { void lookup(); }} onReplay={() => { if (saved) { void dispatch(saved); } }} onCorrect={correctRefused} onNew={startNew} />
    <IssuanceRecoveryStatus saved={saved} outcome={outcome} receipt={receipt} receiptKey={receiptKey} />
  </Space>;
}

function useIssuanceDraft({ staffUserId, reset }: { staffUserId: string; reset: UseFormReturn<BatchTerms>["reset"] }) {
  const [editingCorrection, setEditingCorrection] = useState(false);
  const [draft, setDraft] = useState<IssuanceDraftRead | null>(null);
  const [lookupKey, setLookupKey] = useState("");
  useEffect(() => {
    const loaded = readForStaff(staffUserId);
    setDraft(loaded);
    if (loaded.kind === "saved") {
      const { requestKey, ...terms } = activeIssuanceCommand(loaded);
      reset(terms);
      setLookupKey(requestKey);
    }
  }, [reset, staffUserId]);
  const saved = draft?.kind === "saved" ? draft : null;
  return { editingCorrection, setEditingCorrection, draft, setDraft, lookupKey, setLookupKey, saved };
}

function IssuanceTermsForm({ form, draft, busy, editingCorrection, creating, status, outcome, input, onSubmit }: {
  form: UseFormReturn<BatchTerms>; draft: IssuanceDraftRead | null; busy: boolean; editingCorrection: boolean;
  creating: boolean; status: string; outcome: string; input?: AdminPromotionCodeBatchInput; onSubmit: (terms: BatchTerms) => Promise<void>;
}) {
  const t = useMessages(clientPromotionAdminMessages);
  const submitted = input && { startsAt: input.startsAt, endsAt: input.endsAt,
    count: input.count, batchMaximumClaims: input.batchMaximumClaims,
    maximumClaims: input.maximumClaims, maximumUserClaims: input.maximumUserClaims };
  return <FormProvider {...form}><form method="post" data-promotion-batch-status={status} data-promotion-batch-outcome={outcome} data-promotion-batch-input={submitted ? JSON.stringify(submitted) : undefined} onSubmit={form.handleSubmit(onSubmit)}>
    <Form component={false} layout="vertical" disabled={busy || (draft?.kind !== "empty" && !editingCorrection)}>
      <PromotionField<BatchTerms> name="campaignId" label={t.campaignId()} />
      <PromotionField<BatchTerms> name="ruleKey" label={t.ruleKey()} />
      <PromotionField<BatchTerms> name="label" label={t.label()} maxLength={MAX_PROMOTION_CODE_LABEL_LENGTH} />
      <div className="grid gap-4 md:grid-cols-2">
        <PromotionField<BatchTerms> name="count" label={t.count()} kind="number" />
        <PromotionField<BatchTerms> name="batchMaximumClaims" label={t.batchMaximumClaims()} kind="number" />
        <PromotionField<BatchTerms> name="maximumClaims" label={t.maximumClaims()} kind="number" />
        <PromotionField<BatchTerms> name="maximumUserClaims" label={t.maximumUserClaims()} kind="number" />
        <PromotionField<BatchTerms> name="startsAt" label={t.startsUtc()} kind="utc" />
        <PromotionField<BatchTerms> name="endsAt" label={t.endsUtc()} kind="utc" />
      </div>
      <Button type="primary" htmlType="submit" loading={creating}>{t.format(editingCorrection ? "issuanceCorrectSubmit" : "generateCodes")}</Button>
      {Object.keys(form.formState.errors).length > 0 && <Alert type="error" showIcon message={t.invalid()} />}
    </Form>
    </form></FormProvider>;
}

function IssuanceDraftNotice({ draft }: { draft: IssuanceDraftRead | null }) {
  const t = useMessages(clientPromotionAdminMessages);
  return <>
    {(draft?.kind === "invalid" || draft?.kind === "unavailable") && <Alert type="error" showIcon message={t.issuanceStorageBlocked()} />}
    {draft?.kind === "saved" && <Alert type="warning" showIcon message={t.issuanceOriginal()} description={<Typography.Text copyable>{draft.command.requestKey}</Typography.Text>} />}
  </>;
}

function IssuanceRecoveryControls({ saved, busy, editingCorrection, lookupKey, creating, reading, reconciled, onLookupKey, onRead, onReplay, onCorrect, onNew }: {
  saved: SavedIssuanceDraft | null; busy: boolean; editingCorrection: boolean; lookupKey: string; creating: boolean; reading: boolean; reconciled: boolean;
  onLookupKey: (value: string) => void; onRead: () => void; onReplay: () => void; onCorrect: () => void; onNew: () => void;
}) {
  const t = useMessages(clientPromotionAdminMessages);
  return <Space wrap>
    <Input aria-label={t.issuanceRequestKey()} value={lookupKey} maxLength={adminPromotionCodeBatchCreateSchema.shape.requestKey.maxLength ?? undefined} onChange={(event) => onLookupKey(event.target.value)} />
    <Button disabled={busy || lookupKey.length === 0} loading={reading} onClick={onRead}>{t.issuanceRead()}</Button>
    <Button disabled={busy || !saved || editingCorrection} loading={creating} onClick={onReplay}>{t.issuanceReplay()}</Button>
    <Button disabled={busy || saved?.phase !== "refused" || editingCorrection} onClick={onCorrect}>{t.issuanceCorrect()}</Button>
    <Button disabled={busy || !reconciled} onClick={onNew}>{t.issuanceNew()}</Button>
  </Space>;
}

function IssuanceRecoveryStatus({ saved, outcome, receipt, receiptKey }: {
  saved: SavedIssuanceDraft | null; outcome: string; receipt: PromotionCodeBatchReceipt | null; receiptKey: string;
}) {
  const t = useMessages(clientPromotionAdminMessages);
  return <>
    {saved?.phase === "refused" && <Alert type="warning" showIcon message={t.issuanceRefusedAttempt()} description={t.refused( { code: saved.refusalCode ?? "unknown" })} />}
    {outcome === "absent" && <Alert type="warning" showIcon message={t.issuanceAbsent()} />}
    {saved?.phase !== "refused" && !["none", "reconciled", "absent", "pending", "reading"].includes(outcome) && <Alert type="error" showIcon message={t.issuanceUnknown()} description={t.refused( { code: outcome })} />}
    {saved && (saved.correction || receiptKey === saved.command.requestKey) && <IssuanceProposalComparison draft={saved} receipt={receiptKey === saved.command.requestKey ? receipt : null} />}
    {receipt && <IssuanceReceipt receipt={receipt} />}
  </>;
}

function IssuanceReceipt({ receipt }: { receipt: PromotionCodeBatchReceipt }) {
  const t = useMessages(clientPromotionAdminMessages);
  return <div data-promotion-issuance-receipt={receipt.batch.batchId}>
    <Typography.Paragraph>{t.batchId()}: <Typography.Text copyable>{receipt.batch.batchId}</Typography.Text> · {receipt.batch.count} · <Tag>{t.format(receipt.batch.disabledAt === null ? "enabled" : "disabled")}</Tag></Typography.Paragraph>
    <ProTable<PromotionCode> rowKey="codeId" dataSource={receipt.codes} search={false} pagination={false} options={false} scroll={{ x: "max-content" }} columns={[
      { title: t.code(), dataIndex: "code", copyable: true },
      { title: t.codeId(), dataIndex: "codeId", copyable: true },
      { title: t.state(), render: (_, code) => <Tag>{t.format(code.disabledAt === null ? "enabled" : "disabled")}</Tag> },
    ]} />
  </div>;
}

/** @aiPurpose Persist original staff issuance before dispatch and reconcile it explicitly after unknown outcomes. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function IssuanceProposalComparison({ draft, receipt }: { draft: SavedIssuanceDraft; receipt: PromotionCodeBatchReceipt | null }) {
  const t = useMessages(clientPromotionAdminMessages);
  const first = receipt?.codes[0];
  const actual = receipt && first ? { campaignId: receipt.batch.campaignId, ruleKey: receipt.batch.ruleKey, label: receipt.batch.label,
    count: receipt.batch.count, batchMaximumClaims: receipt.batch.maximumClaims, maximumClaims: first.maximumClaims,
    maximumUserClaims: first.maximumUserClaims, startsAt: first.startsAt, endsAt: first.endsAt } : null;
  const correctedLost = draft.correction && receipt && promotionCodeBatchReplayFailure({ command: draft.correction, receipt });
  const fields = ["campaignId", "ruleKey", "label", "count", "batchMaximumClaims", "maximumClaims", "maximumUserClaims", "startsAt", "endsAt"] as const;
  const rows = fields.map((field) => ({ field, label: t.format(field === "startsAt" ? "startsUtc" : field === "endsAt" ? "endsUtc" : field),
    original: draft.command[field], correction: draft.correction?.[field], actual: actual?.[field] }));
  function display({ field, value }: { field: string; value: string | number | undefined }) {
    if (value === undefined) {
      return t.issuanceNotRecorded();
    }
    return (field === "startsAt" || field === "endsAt") && typeof value === "number" ? promotionUtcInputValue(value) : String(value);
  }
  return <div data-promotion-issuance-comparison>
    {correctedLost && <Alert type="warning" showIcon message={t.issuanceCorrectionLost()} />}
    <ProTable<(typeof rows)[number]> rowKey="field" dataSource={rows} search={false} pagination={false} options={false} scroll={{ x: "max-content" }} columns={[
      { title: t.issuanceParameter(), dataIndex: "label" },
      { title: t.issuanceOriginalTerms(), render: (_, row) => display({ field: row.field, value: row.original }) },
      { title: t.issuanceCorrectedTerms(), render: (_, row) => display({ field: row.field, value: row.correction }) },
      { title: t.issuanceCommittedTerms(), render: (_, row) => <Typography.Text type={row.actual !== undefined && row.actual !== (row.correction ?? row.original) ? "warning" : undefined}>{display({ field: row.field, value: row.actual })}</Typography.Text> },
    ]} />
  </div>;
}

function storageForStaff(staffUserId: string) {
  return { scope: { installation: window.location.origin, staffUserId }, storage: window.sessionStorage };
}

function readForStaff(staffUserId: string): IssuanceDraftRead {
  try {
    return readIssuanceDraft(storageForStaff(staffUserId));
  } catch {
    return { kind: "unavailable" };
  }
}
