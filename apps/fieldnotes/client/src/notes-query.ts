/** @aiPurpose Share the same workspace collection between inventory, explicit reload and save readback. */
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";

export function notesQuery(workspaceId: string) {
  return queryOptions({
    queryKey: ["notes", workspaceId],
    queryFn: ({ signal }) => browserActionClient.listNotes({ workspaceId }, { signal }),
  });
}

/** Read the current revision without using the editor's pinned snapshot. */
export async function reloadListedNote({ query, workspaceId, noteId }: { query: QueryClient; workspaceId: string; noteId: string }): Promise<Note> {
  const notes = await query.fetchQuery(notesQuery(workspaceId));
  const note = notes.find((entry) => entry.id === noteId);
  if (!note) {
    throw new Error("The selected note is no longer in the workspace listing");
  }
  return note;
}

export function notePath(noteId: string) {
  return `/workspace/${encodeURIComponent(noteId)}`;
}

export type Note = Awaited<ReturnType<typeof browserActionClient.listNotes>>[number];
