"use client";

import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useHttpRead } from "@xsaas/saas-client/runtime/use-http-read.ts";
import type { HttpReadState } from "@xsaas/saas-client/runtime/use-http-read.ts";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import type { ActionServerError } from "@xsaas/saas-client/runtime/action.ts";
import { invalidateClientReads } from "@xsaas/saas-client/runtime/completion.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { libraryNoteSchema, LIBRARY_NOTE_MAX_LENGTH, type LibraryItem } from "../../contracts/workspace-library.ts";
import { deleteLibraryEntry, deleteStaffLibraryEntry, isLibraryAccessRefused, isLibraryMutationUnconfirmed, readLibraryEntry, readStaffLibraryEntry, updateLibraryEntry, updateStaffLibraryEntry } from "./library-operations.ts";
import { useLibraryDraftGuard } from "./use-library-draft-guard.ts";
import { LibraryArticleReference, LibraryEntryRevision, LibraryEntrySnapshot } from "./library-entry-content.tsx";

export function LibraryEntryEditor({ workspaceId, entryId, audience }: { workspaceId: string; entryId: string; audience: "member" | "staff" }) {
  const state = useHttpRead({ key: JSON.stringify(["example-library-entry", audience, entryId]), workspaceId, read: ({ signal }) => (audience === "staff" ? readStaffLibraryEntry : readLibraryEntry)({ workspaceId, entryId }, { signal }) });
  return <EntryDraft key={state.scopeKey} state={state} audience={audience} />;
}

function EntryDraft({ state, audience }: { state: HttpReadState<LibraryItem>; audience: "member" | "staff" }) {
  const t = useMessages(clientExampleMessages);
  const [entry, setEntry] = useState(state.data);
  const [deleted, setDeleted] = useState(false);
  const [refusal, setRefusal] = useState<string>();
  // A completion refresh may hide an editor, but must not erase its draft or original command.
  if (!entry && state.data && !deleted && !refusal) {
    setEntry(state.data);
  }
  const refused = isLibraryAccessRefused(state.errorCode);
  if (entry && refused && !deleted) {
    setEntry(undefined);
  }
  if (refusal) {
    return <div role="alert"><p>{refusal}</p><Button onClick={() => { setRefusal(undefined); setEntry(undefined); invalidateClientReads(); }}>{t.refresh()}</Button></div>;
  }
  if (deleted && entry) {
    const back = libraryListPath({ audience, workspaceId: entry.workspaceId });
    return <div className="space-y-3"><p role="status">{t.deleted()}</p><Link data-client-workspace-link="true" className="underline" to={back}>{t.back()}</Link></div>;
  }
  return <>
    <EntryReadFeedback state={state} />
    <div hidden={state.isLoading || Boolean(state.error)}>{entry && !refused && <EntryFields entry={{ ...entry, content: state.data?.content ?? entry.content }} audience={audience} onDeleted={() => setDeleted(true)} onRefused={setRefusal} />}</div>
  </>;
}

function EntryReadFeedback({ state }: { state: HttpReadState<LibraryItem> }) {
  const t = useMessages(clientExampleMessages);
  return <>
    {state.isLoading && <p role="status">{t.loadingEntries()}</p>}
    {state.error && <div role="alert"><p>{state.error}</p><Button onClick={invalidateClientReads}>{t.refresh()}</Button></div>}
  </>;
}

function EntryFields({ entry, audience, onDeleted, onRefused }: { entry: LibraryItem; audience: "member" | "staff"; onDeleted(): void; onRefused(message: string): void }) {
  const t = useMessages(clientExampleMessages);
  const form = useForm<{ note: string }>({ resolver: zodResolver(libraryNoteSchema), defaultValues: { note: entry.note } });
  const { confirmed, uncertain, conflicted, checkAttempt, update, remove, checkCurrent, adoptCurrent } = useEntryCommands({ entry, audience, form, onDeleted, onRefused });
  const busy = update.isExecuting || remove.isExecuting;
  const locked = busy || uncertain || conflicted;
  const back = libraryListPath({ audience, workspaceId: entry.workspaceId });
  useLibraryDraftGuard({ enabled: form.formState.isDirty || busy || uncertain, message: uncertain || busy ? t.leavePending() : t.discardChanges() });
  return <form method="post" className="space-y-4 rounded border p-4" onSubmit={form.handleSubmit(({ note }) => {
    if (!locked && form.formState.isDirty) {
      update.execute({ workspaceId: entry.workspaceId, entryId: entry.id, note, expectedRevision: confirmed.revision });
    }
  })}>
    <LibraryArticleReference content={entry.content} />
    <LibraryEntryRevision revision={confirmed.revision} />
    <label className="grid gap-1">{t.note()}<textarea className="min-h-40 rounded border bg-background p-2" maxLength={LIBRARY_NOTE_MAX_LENGTH} {...form.register("note")} disabled={locked} /></label>
    <EntryWriteFeedback uncertain={uncertain} conflicted={conflicted} errors={[update.result.serverError, remove.result.serverError]} />
    <div className="flex flex-wrap gap-3">
      <Button type="submit" disabled={locked || !form.formState.isDirty}>{busy ? t.working() : t.save()}</Button>
      <Button type="button" variant="destructive" disabled={locked} onClick={() => {
        if (window.confirm(t.confirmDelete())) {
          remove.execute({ workspaceId: entry.workspaceId, entryId: entry.id, expectedRevision: confirmed.revision });
        }
      }}>{t.delete()}</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={checkCurrent}>{t.checkCurrent()}</Button>
      <Link data-client-workspace-link="true" className="self-center underline" to={back}>{t.back()}</Link>
    </div>
    {checkAttempt > 0 && <EntryReconciliation key={checkAttempt} workspaceId={entry.workspaceId} entryId={entry.id} audience={audience} onRefused={onRefused} onAdopt={adoptCurrent} />}
  </form>;
}

function useEntryCommands({ entry, audience, form, onDeleted, onRefused }: { entry: LibraryItem; audience: "member" | "staff"; form: UseFormReturn<{ note: string }>; onDeleted(): void; onRefused(message: string): void }) {
  const t = useMessages(clientExampleMessages);
  const [confirmed, setConfirmed] = useState(entry);
  const [uncertain, setUncertain] = useState(false);
  const [conflicted, setConflicted] = useState(false);
  const [checkAttempt, setCheckAttempt] = useState(0);
  function onMutationError({ error }: { error: { serverError?: ActionServerError } }) {
    setUncertain(isLibraryMutationUnconfirmed(error.serverError?.code));
    setConflicted(error.serverError?.code === "CONFLICT");
    if (isLibraryAccessRefused(error.serverError?.code)) {
      onRefused(error.serverError?.message || t.failed());
    }
  }
  const update = useAppAction({
    action: audience === "staff" ? updateStaffLibraryEntry : updateLibraryEntry,
    feedback: { success: t.saved(), error: false },
    onSuccess: ({ data }) => { setConfirmed({ ...data, content: confirmed.content }); form.reset({ note: data.note }); invalidateClientReads(); },
    onError: onMutationError,
  });
  const remove = useAppAction({
    action: audience === "staff" ? deleteStaffLibraryEntry : deleteLibraryEntry,
    feedback: { success: t.deleted(), error: false },
    onSuccess: () => { onDeleted(); form.reset({ note: "" }); invalidateClientReads(); },
    onError: onMutationError,
  });
  function adoptCurrent(current: LibraryItem) {
    if (!form.formState.isDirty || window.confirm(t.discardChanges())) {
      setConfirmed(current);
      form.reset({ note: current.note });
      setUncertain(false);
      setConflicted(false);
      update.reset();
      remove.reset();
      setCheckAttempt(0);
      invalidateClientReads();
    }
  }
  return { confirmed, uncertain, conflicted, checkAttempt, update, remove, adoptCurrent, checkCurrent: () => setCheckAttempt((value) => value + 1) };
}

function libraryListPath({ audience, workspaceId }: { audience: "member" | "staff"; workspaceId: string }) {
  return `${audience === "staff" ? "/admin/library" : "/dashboard/reading-list"}?${new URLSearchParams({ workspace: workspaceId })}`;
}

function EntryWriteFeedback({ uncertain, conflicted, errors: [updateError, removeError] }: { uncertain: boolean; conflicted: boolean; errors: [ActionServerError | undefined, ActionServerError | undefined] }) {
  const t = useMessages(clientExampleMessages);
  return <>
    {uncertain && <p role="alert">{t.mutationUnknown()}</p>}
    {conflicted && <p role="alert">{t.revisionConflict()}</p>}
    {!uncertain && !conflicted && (updateError || removeError) && <p role="alert">{updateError?.message || removeError?.message || t.failed()}</p>}
  </>;
}

function EntryReconciliation({ workspaceId, entryId, audience, onAdopt, onRefused }: { workspaceId: string; entryId: string; audience: "member" | "staff"; onAdopt(entry: LibraryItem): void; onRefused(message: string): void }) {
  const t = useMessages(clientExampleMessages);
  const state = useHttpRead({ key: JSON.stringify(["example-library-reconcile", audience, entryId]), workspaceId, read: ({ signal }) => (audience === "staff" ? readStaffLibraryEntry : readLibraryEntry)({ workspaceId, entryId }, { signal }) });
  useEffect(() => {
    if (isLibraryAccessRefused(state.errorCode)) {
      onRefused(state.error || t.entryNotFound());
    }
  }, [state.errorCode, state.error, onRefused, t]);
  if (state.isLoading) {
    return <p role="status">{t.loadingEntries()}</p>;
  }
  if (state.error || !state.data) {
    return <p role="alert">{state.error || t.entryNotFound()}</p>;
  }
  return <div className="space-y-2 rounded border p-3"><h2 className="font-medium">{t.currentNotes()}</h2><LibraryEntrySnapshot entry={state.data} /><Button type="button" variant="outline" onClick={() => {
    if (state.data) {
      onAdopt(state.data);
    }
  }}>{t.reloadEntry()}</Button></div>;
}
