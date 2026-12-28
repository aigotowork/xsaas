"use client";
/** @aiPurpose Own one draft and the server revision it can safely replace. */
import { useCallback, useEffect, useRef, useState } from "react";
import { useBeforeUnload, useBlocker, useNavigate } from "react-router";
import { ORPCError } from "@orpc/client";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient, type QueryClient, type UseMutationResult } from "@tanstack/react-query";
import type { z } from "zod";
import { createNoteSchema } from "@xsaas/app/contracts/notes.ts";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { clientFieldnotesMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Textarea } from "@xsaas/ui/components/forms/textarea.tsx";
import { notePath, notesQuery, reloadListedNote, type Note } from "./notes-query.ts";

/** @aiPurpose Edit the selected note or create a new one without losing the draft on a refused save. */
export function NoteEditor(props: NoteEditorProps) {
  const navigate = useNavigate();
  const editor = useNoteDraft(props);
  const { createdId, protectedDraft } = editor;
  useEffect(() => {
    if (createdId && !protectedDraft) {
      void navigate(notePath(createdId), { replace: true });
    }
  }, [createdId, protectedDraft, navigate]);

  return <section className="space-y-4">
    <NoteForm editor={editor} />
    <DraftExit protectedDraft={protectedDraft} />
  </section>;
}

function NoteForm({ editor }: { editor: ReturnType<typeof useNoteDraft> }) {
  const t = useMessages(clientFieldnotesMessages);
  const { form, saving, busy, reload, submit, feedback } = editor;
  return <form method="post" onSubmit={submit} className="space-y-4">
    <NoteField form={form} name="title" label={t.title()} disabled={busy} />
    <NoteField form={form} name="body" label={t.body()} disabled={busy} />
    <div className="flex gap-3">
      <Button type="submit" disabled={busy || !form.formState.isDirty} aria-busy={saving}>{t.save()}</Button>
      {reload && <Button type="button" variant="outline" disabled={busy} onClick={reload}>{t.reload()}</Button>}
    </div>
    <NoteFeedback feedback={feedback} />
  </form>;
}

function NoteField({ form, name, label, disabled }: {
  form: UseFormReturn<NoteInput>; name: "title" | "body"; label: string; disabled: boolean;
}) {
  const t = useMessages(clientFieldnotesMessages);
  const id = `note-${name}`;
  const invalid = Boolean(form.formState.errors[name]);
  const attributes = {
    ...form.register(name), id, disabled,
    "aria-invalid": invalid, "aria-describedby": invalid ? `${id}-error` : undefined,
  };
  return <div className="space-y-2">
    <label htmlFor={id}>{label}</label>
    {name === "title" ? <Input {...attributes} /> : <Textarea rows={12} {...attributes} />}
    {invalid && <p id={`${id}-error`} role="alert">{t.failed()}</p>}
  </div>;
}

function NoteFeedback({ feedback }: { feedback: Feedback | undefined }) {
  const t = useMessages(clientFieldnotesMessages);
  switch (feedback) {
    case "saved":
      return <p role="status">{t.saved()}</p>;
    case "conflict":
      return <p role="alert">{t.conflict()}</p>;
    case "failed":
      return <p role="alert">{t.failed()}</p>;
    default:
      return null;
  }
}

function DraftExit({ protectedDraft }: { protectedDraft: boolean }) {
  useBeforeUnload(useCallback((event: BeforeUnloadEvent) => {
    if (protectedDraft) {
      event.preventDefault();
    }
  }, [protectedDraft]));
  const blocker = useBlocker(({ currentLocation, nextLocation }) => protectedDraft && currentLocation.pathname !== nextLocation.pathname);
  if (blocker.state !== "blocked") {
    return null;
  }
  return <DiscardDraft onCancel={blocker.reset} onDiscard={blocker.proceed} />;
}

function DiscardDraft({ onCancel, onDiscard }: { onCancel(): void; onDiscard(): void }) {
  const t = useMessages(clientFieldnotesMessages);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} aria-labelledby="discard-note-title" onCancel={(event) => { event.preventDefault(); onCancel(); }} className="m-auto rounded-md border bg-background p-6 text-foreground space-y-4">
    <h2 id="discard-note-title">{t.unsavedChanges()}</h2>
    <div className="flex gap-3"><Button autoFocus onClick={onCancel}>{t.cancel()}</Button><Button variant="destructive" onClick={onDiscard}>{t.discard()}</Button></div>
  </dialog>;
}

function useNoteDraft({ workspaceId, note }: NoteEditorProps) {
  const t = useMessages(clientFieldnotesMessages);
  const [confirmed, setConfirmed] = useState(note);
  const form = useForm<NoteInput>({ resolver: zodResolver(createNoteSchema), defaultValues: draftFields({ workspaceId, note }) });
  const { isDirty } = form.formState;
  const { action, run } = useNoteCommand({ workspaceId, onAccept: (result) => {
    setConfirmed(result);
    form.reset(draftFields({ workspaceId, note: result }));
  } });

  function reload(current: Note) {
    if (!isDirty || globalThis.confirm(t.unsavedChanges())) {
      run({ kind: "reload", workspaceId, noteId: current.id });
    }
  }

  const saving = action.isPending && action.variables.kind !== "reload";
  return {
    form,
    saving,
    busy: action.isPending,
    protectedDraft: isDirty || saving,
    ...commandOutcome(action),
    reload: confirmed ? () => reload(confirmed) : undefined,
    submit: form.handleSubmit((input) => run(confirmed
      ? { kind: "update", input: { ...input, id: confirmed.id, revision: confirmed.revision } }
      : { kind: "create", input })),
  };
}

function useNoteCommand({ workspaceId, onAccept }: { workspaceId: string; onAccept(note: Note): void }) {
  const query = useQueryClient();
  const inFlight = useRef(false);
  const action = useMutation({
    mutationFn: (command: NoteCommand) => runNoteCommand({ command, query }),
    onSuccess: (note, command) => {
      onAccept(note);
      if (command.kind !== "reload") {
        const { queryKey } = notesQuery(workspaceId);
        query.setQueryData(queryKey, (previous) => [note, ...(previous ?? []).filter((entry) => entry.id !== note.id)]);
        void query.invalidateQueries({ queryKey });
      }
    },
    onSettled: () => { inFlight.current = false; },
  });

  function run(command: NoteCommand) {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    action.mutate(command);
  }

  return { action, run };
}

async function runNoteCommand({ command, query }: { command: NoteCommand; query: QueryClient }): Promise<Note> {
  switch (command.kind) {
    case "create":
      return browserActionClient.createNote(command.input);
    case "update":
      return browserActionClient.updateNote(command.input);
    case "reload":
      return reloadListedNote({ query, workspaceId: command.workspaceId, noteId: command.noteId });
  }
}

function commandOutcome(action: UseMutationResult<Note, Error, NoteCommand>): { feedback?: Feedback; createdId?: string } {
  if (action.isError) {
    return { feedback: commandRefusal({ command: action.variables, error: action.error }) };
  }
  if (!action.isSuccess) {
    return {};
  }
  return {
    feedback: SAVE_FEEDBACK[action.variables.kind],
    createdId: action.variables.kind === "create" ? action.data.id : undefined,
  };
}

function commandRefusal({ command, error }: { command: NoteCommand; error: Error }): Feedback {
  return command.kind === "update" && error instanceof ORPCError && error.code === "CONFLICT" ? "conflict" : "failed";
}

function draftFields({ workspaceId, note }: NoteEditorProps): NoteInput {
  const { title, body } = note ?? EMPTY_NOTE_FIELDS;
  return { workspaceId, title, body };
}

const EMPTY_NOTE_FIELDS = { title: "", body: "" };
const SAVE_FEEDBACK = { create: "saved", update: "saved", reload: undefined } as const;

interface NoteEditorProps {
  workspaceId: string;
  note?: Note;
}

type NoteInput = z.input<typeof createNoteSchema>;
type NoteCommand =
  | { kind: "create"; input: NoteInput }
  | { kind: "update"; input: NoteInput & Pick<Note, "id" | "revision"> }
  | { kind: "reload"; workspaceId: string; noteId: string };
type Feedback = "saved" | "conflict" | "failed";
