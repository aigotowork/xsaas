"use client";
/** @aiPurpose List and select notes in the current personal workspace. */
import { useState } from "react";
import { Link, useMatch, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { clientFieldnotesMessages, clientErrorsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { Button, buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { SignOutButton } from "./identity.tsx";
import { NoteEditor } from "./note-editor.tsx";
import { notePath, notesQuery, type Note } from "./notes-query.ts";

/** @aiPurpose Keep Notes scoped to the personal workspace of the live session. */
export function NotesWorkspace() {
  const identity = useSessionStore((state) => state.session);
  const errors = useMessages(clientErrorsMessages);
  const workspace = identity?.teams?.find((team) => team.kind === "personal");
  if (!workspace) {
    return <p role="alert">{errors.notAuthorized()}</p>;
  }
  return <WorkspaceNotes key={workspace.id} workspaceId={workspace.id} />;
}

function WorkspaceNotes({ workspaceId }: { workspaceId: string }) {
  const t = useMessages(clientFieldnotesMessages);
  return <main className="container mx-auto space-y-6 px-5 py-8">
    <header className="flex items-center justify-between gap-4">
      <h1 className="text-2xl font-semibold">{t.notes()}</h1>
      <div className="flex items-center gap-4"><Link to="/workspace/new" className={buttonVariants()}>{t.newNote()}</Link><SignOutButton /></div>
    </header>
    <NoteCollection workspaceId={workspaceId} />
  </main>;
}

function NoteCollection({ workspaceId }: { workspaceId: string }) {
  const t = useMessages(clientFieldnotesMessages);
  const errors = useMessages(clientErrorsMessages);
  const { noteId } = useParams();
  const creating = Boolean(useMatch("/workspace/new"));
  const list = useQuery(notesQuery(workspaceId));
  return <>
    {list.isPending && <p role="status">{t.loading()}</p>}
    {list.isError && <div role="alert">{t.failed()}<Button onClick={() => { void list.refetch(); }}>{errors.retry()}</Button></div>}
    {list.data && <div className="grid gap-6 md:grid-cols-3">
      <NoteInventory notes={list.data} noteId={noteId} />
      <div className="md:col-span-2"><SelectedNote key={noteId} workspaceId={workspaceId} notes={list.data} noteId={noteId} creating={creating} /></div>
    </div>}
  </>;
}

function NoteInventory({ notes, noteId }: { notes: Note[]; noteId?: string }) {
  const t = useMessages(clientFieldnotesMessages);
  return <nav aria-label={t.notes()} className="space-y-2">
    {notes.length === 0 && <p>{t.empty()}</p>}
    {notes.map((note) => <Link key={note.id} to={notePath(note.id)} aria-current={note.id === noteId ? "page" : undefined}
      className="block rounded-md border p-3 aria-[current=page]:border-primary"><span className="font-medium">{note.title}</span></Link>)}
  </nav>;
}

function SelectedNote({ workspaceId, notes, noteId, creating }: { workspaceId: string; notes: Note[]; noteId?: string; creating: boolean }) {
  if (creating) {
    return <NoteEditor workspaceId={workspaceId} />;
  }
  if (!noteId) {
    return null;
  }
  return <ExistingNote workspaceId={workspaceId} latest={notes.find((note) => note.id === noteId)} />;
}

function ExistingNote({ workspaceId, latest }: { workspaceId: string; latest?: Note }) {
  const t = useMessages(clientFieldnotesMessages);
  const [opened, setOpened] = useState(latest);
  // The bounded listing can move past an open note during a background read.
  const note = opened ?? latest;
  if (note !== opened) {
    setOpened(note);
  }
  return note ? <NoteEditor workspaceId={workspaceId} note={note} /> : <p role="alert">{t.notFound()}</p>;
}
