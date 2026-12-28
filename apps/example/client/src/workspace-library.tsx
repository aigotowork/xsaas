"use client";

import { useEffect, useId, useState } from "react";
import { Link } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useHttpRead } from "@xsaas/saas-client/runtime/use-http-read.ts";
import type { HttpReadState } from "@xsaas/saas-client/runtime/use-http-read.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { invalidateClientReads } from "@xsaas/saas-client/runtime/completion.ts";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import type { ActionServerError } from "@xsaas/saas-client/runtime/action.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { LIBRARY_NOTE_MAX_LENGTH, libraryCreateSchema, type LibraryChoices, type LibraryCreate, type LibraryPage, type LibraryReference } from "../../contracts/workspace-library.ts";
import { createLibraryEntry, findSavedReference, isLibraryAccessRefused, isLibraryMutationUnconfirmed, readLibraryChoices, readLibraryEntries, selectLibraryWorkspace } from "./library-operations.ts";
import { LibraryEntryEditor } from "./workspace-library-editor.tsx";
import { LibraryEntrySnapshot } from "./library-entry-content.tsx";
import { useLibraryDraftGuard } from "./use-library-draft-guard.ts";
import { useLibraryLocation } from "./use-library-location.ts";

export function WorkspaceLibraryScreen() {
  const t = useMessages(clientExampleMessages);
  const workspaceSelectId = useId();
  const session = useSessionStore((state) => state.session);
  const { location, navigate } = useLibraryLocation();
  const workspaceId = location.workspace ?? session?.selectedTeam ?? session?.teams?.[0]?.id ?? null;
  const entryId = location.entry;
  const selection = useAppAction({ action: selectLibraryWorkspace, onSuccess: ({ data }) => {
    useSessionStore.getState().setSelectedTeam(data.selectedTeam);
    if (data.selectedTeam) {
      void navigate({ workspace: data.selectedTeam });
    }
  } });
  return <section className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <h1 className="text-2xl font-semibold">{t.workspaceLibrary()}</h1>
      <div className="grid gap-1"><label htmlFor={workspaceSelectId}>{t.workspace()}</label><select id={workspaceSelectId} className="rounded border bg-background p-2" disabled={selection.isExecuting || Boolean(entryId) || location.add === "1"} value={workspaceId ?? ""} onChange={(event) => {
        selection.execute({ selectedTeam: event.target.value });
      }}><option value="" disabled>{t.chooseWorkspace()}</option>{session?.teams?.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></div>
    </div>
    {workspaceId ? entryId ? <LibraryEntryEditor workspaceId={workspaceId} entryId={entryId} audience="member" /> : <LibraryEntries key={workspaceId} workspaceId={workspaceId} /> : <p>{t.chooseWorkspace()}</p>}
  </section>;
}

function LibraryEntries({ workspaceId }: { workspaceId: string }) {
  const { location } = useLibraryLocation();
  const cursor = location.cursor ?? undefined;
  const state = useHttpRead({ key: JSON.stringify(["example-library", cursor]), workspaceId, read: ({ signal }) => readLibraryEntries({ workspaceId, cursor }, { signal }) });
  return <LibraryEntriesContent key={state.scopeKey} workspaceId={workspaceId} state={state} />;
}

function LibraryEntriesContent({ workspaceId, state }: { workspaceId: string; state: HttpReadState<LibraryPage> }) {
  const t = useMessages(clientExampleMessages);
  const { location, navigate } = useLibraryLocation();
  const adding = location.add === "1";
  const cursor = location.cursor;
  const refused = isLibraryAccessRefused(state.errorCode);
  return <div className="space-y-4">
    <div className="flex gap-3"><Button disabled={adding || state.isLoading || Boolean(state.error)} onClick={() => { void navigate({ workspace: workspaceId, add: "1" }); }}>{t.addEntry()}</Button><Button variant="outline" onClick={invalidateClientReads}>{t.refresh()}</Button></div>
    {adding && !refused && <LibraryCreateForm workspaceId={workspaceId} onClose={() => { void navigate({ workspace: workspaceId }); }} />}
    {state.isLoading && <p role="status">{t.loadingEntries()}</p>}
    {state.error && <p role="alert">{state.error}</p>}
    {!state.isLoading && !state.error && state.data && <>
    {state.data.items.length === 0 && <p>{t.entriesEmpty()}</p>}
    <ul className="divide-y rounded border">{state.data.items.map((entry) => <li key={entry.id} className="space-y-2 p-4">
      <LibraryEntrySnapshot entry={entry} />
      <Link data-client-workspace-link="true" className="underline" to={`?${new URLSearchParams({ workspace: workspaceId, entry: entry.id })}`}>{t.edit()}</Link>
    </li>)}</ul>
    <div className="flex gap-3">
      {cursor && <Button variant="outline" disabled={adding} onClick={() => { void navigate({ workspace: workspaceId }); }}>{t.firstPage()}</Button>}
      {state.data.nextCursor && <Button variant="outline" disabled={adding} onClick={() => {
        if (state.data?.nextCursor) {
          void navigate({ workspace: workspaceId, cursor: state.data.nextCursor });
        }
      }}>{t.nextPage()}</Button>}
    </div>
    </>}
  </div>;
}

function LibraryCreateForm({ workspaceId, onClose }: { workspaceId: string; onClose(): void }) {
  const choices = useHttpRead({ key: "example-library-choices", workspaceId, read: ({ signal }) => readLibraryChoices({ workspaceId }, { signal }) });
  return <CreateEntryDraft key={choices.scopeKey} choices={choices} workspaceId={workspaceId} onClose={onClose} />;
}

function CreateEntryDraft({ choices, workspaceId, onClose }: { choices: HttpReadState<LibraryChoices>; workspaceId: string; onClose(): void }) {
  const t = useMessages(clientExampleMessages);
  const [articles, setArticles] = useState(choices.data?.articles);
  const [refusal, setRefusal] = useState<string>();
  if (!articles && choices.data && !refusal) {
    setArticles(choices.data.articles);
  }
  const refused = isLibraryAccessRefused(choices.errorCode);
  if (articles && refused) {
    setArticles(undefined);
  }
  if (refusal) {
    return <div role="alert"><p>{refusal}</p><Button variant="outline" onClick={onClose}>{t.cancel()}</Button></div>;
  }
  return <>
    {choices.isLoading && <p role="status">{t.loading()}</p>}
    {choices.error && <div role="alert"><p>{choices.error}</p><Button variant="outline" onClick={invalidateClientReads}>{t.refresh()}</Button>{!articles && <Button variant="outline" onClick={onClose}>{t.cancel()}</Button>}</div>}
    {articles && !refused && <CreateEntryFields workspaceId={workspaceId} articles={choices.data?.articles ?? articles} choicesReady={!choices.isLoading && !choices.error} onClose={onClose} onRefused={setRefusal} />}
  </>;
}

function CreateEntryFields({ workspaceId, articles, choicesReady, onClose, onRefused }: { workspaceId: string; articles: LibraryChoices["articles"]; choicesReady: boolean; onClose(): void; onRefused(message: string): void }) {
  const t = useMessages(clientExampleMessages);
  const [uncertain, setUncertain] = useState(false);
  const [checkAttempt, setCheckAttempt] = useState(0);
  const form = useForm<LibraryCreate>({ resolver: zodResolver(libraryCreateSchema), defaultValues: { workspaceId, note: "" } });
  const create = useAppAction({
    action: createLibraryEntry, feedback: { success: t.saved(), error: false },
    onSuccess: () => { guard.allowNavigation(); invalidateClientReads(); onClose(); },
    onError: ({ error }) => {
      setUncertain(isLibraryMutationUnconfirmed(error.serverError?.code));
      if (isLibraryAccessRefused(error.serverError?.code)) {
        onRefused(error.serverError?.message || t.failed());
      }
    },
  });
  const guard = useLibraryDraftGuard({ enabled: form.formState.isDirty || create.isExecuting || uncertain, message: uncertain || create.isExecuting ? t.leavePending() : t.discardChanges() });
  return <form method="post" className="space-y-3 rounded border p-4" onSubmit={form.handleSubmit((input) => {
    if (choicesReady && articles.length > 0 && !create.isExecuting && !uncertain) {
      create.execute(input);
    }
  })}>
    {choicesReady && <LibraryArticlePicker articles={articles} reference={form.watch("reference")} disabled={create.isExecuting || uncertain} onSelect={(reference) => {
      form.setValue("reference", reference, { shouldValidate: true, shouldDirty: true });
    }} />}
    {choicesReady && articles.length === 0 && <p>{t.empty()}</p>}
    <label className="grid gap-1">{t.note()}<textarea className="min-h-28 rounded border bg-background p-2" maxLength={LIBRARY_NOTE_MAX_LENGTH} {...form.register("note")} disabled={create.isExecuting || uncertain} /></label>
    <CreationFeedback invalid={Object.keys(form.formState.errors).length > 0} error={create.result.serverError} uncertain={uncertain} />
    <CreationActions busy={create.isExecuting} uncertain={uncertain} choicesReady={choicesReady && articles.length > 0} canCheck={Boolean((uncertain || create.result.serverError?.code === "CONFLICT") && create.input)} onCheck={() => setCheckAttempt((value) => value + 1)} onClose={onClose} />
    {checkAttempt > 0 && create.input && <CreationReconciliation key={checkAttempt} workspaceId={workspaceId} reference={create.input.reference} onRefused={onRefused} />}
  </form>;
}

function CreationActions({ busy, uncertain, choicesReady, canCheck, onCheck, onClose }: { busy: boolean; uncertain: boolean; choicesReady: boolean; canCheck: boolean; onCheck(): void; onClose(): void }) {
  const t = useMessages(clientExampleMessages);
  return <div className="flex gap-3">
    <Button type="submit" disabled={busy || uncertain || !choicesReady}>{busy ? t.working() : t.save()}</Button>
    {canCheck && <Button type="button" variant="outline" onClick={onCheck}>{t.checkCurrent()}</Button>}
    <Button type="button" variant="outline" disabled={busy} onClick={onClose}>{t.cancel()}</Button>
  </div>;
}

function LibraryArticlePicker({ articles, reference, disabled, onSelect }: { articles: LibraryChoices["articles"]; reference?: LibraryCreate["reference"]; disabled: boolean; onSelect(reference: LibraryCreate["reference"]): void }) {
  const t = useMessages(clientExampleMessages);
  const articleSelectId = useId();
  return <div className="grid gap-1"><label htmlFor={articleSelectId}>{t.article()}</label><select id={articleSelectId} required className="rounded border bg-background p-2" value={reference ? JSON.stringify(reference) : ""} disabled={disabled} onChange={(event) => {
    const article = articles.find((candidate) => JSON.stringify(candidate.reference) === event.target.value);
    if (article) {
      onSelect(article.reference);
    }
  }}><option value="" disabled>{t.chooseArticle()}</option>{articles.map((article) => <option key={JSON.stringify(article.reference)} value={JSON.stringify(article.reference)}>{article.title}</option>)}</select></div>;
}

function CreationFeedback({ invalid, error, uncertain }: { invalid: boolean; error?: ActionServerError; uncertain: boolean }) {
  const t = useMessages(clientExampleMessages);
  return <>
    {invalid && <p role="alert">{t.failed()}</p>}
    {error && <p role="alert">{uncertain ? t.mutationUnknown() : error.message || t.failed()}</p>}
  </>;
}

function CreationReconciliation({ workspaceId, reference, onRefused }: { workspaceId: string; reference: LibraryReference; onRefused(message: string): void }) {
  const t = useMessages(clientExampleMessages);
  const state = useHttpRead({ key: JSON.stringify(["example-create-reconcile", reference]), workspaceId, read: ({ signal }) => findSavedReference({ workspaceId, reference }, { signal }) });
  useEffect(() => {
    if (isLibraryAccessRefused(state.errorCode)) {
      onRefused(state.error || t.failed());
    }
  }, [state.errorCode, state.error, onRefused, t]);
  if (state.isLoading) {
    return <p role="status">{t.loadingEntries()}</p>;
  }
  if (state.error || state.data === undefined) {
    return <p role="alert">{state.error || t.failed()}</p>;
  }
  return state.data ? <div className="space-y-2"><h2 className="font-medium">{t.currentNotes()}</h2><LibraryEntrySnapshot entry={state.data} /><Link data-client-workspace-link="true" className="underline" to={`?${new URLSearchParams({ workspace: workspaceId, entry: state.data.id })}`}>{t.edit()}</Link></div> : <p role="status">{t.notObserved()}</p>;
}
