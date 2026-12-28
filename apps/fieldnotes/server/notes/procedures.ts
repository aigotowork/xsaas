/** @aiPurpose Bind note contracts to application services without acquiring request dependencies. */
import "server-only";
import { implement } from "@orpc/server";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { noteSchema } from "../../contracts/notes.ts";
import type { Note } from "./contracts.ts";
import type { createNotesService } from "./service.ts";
import { notesBrowserContract } from "../../contracts/notes.ts";

const implementation = implement(notesBrowserContract).$context<NotesContext>().use(operationMiddleware);

/** @aiPurpose Execute notes behind shared operation admission and live workspace checks. @aiUsage The App supplies notes per invocation; handlers contain no authentication/storage factories. */
export const notesBrowserRouter = implementation.router({
  listNotes: implementation.listNotes.handler(async ({ input, context }) => (await context.notes.list(input)).map(noteResponse)),
  createNote: implementation.createNote.handler(async ({ input, context }) => noteResponse(await context.notes.create(input))),
  updateNote: implementation.updateNote.handler(async ({ input, context }) => {
    const note = await context.notes.update(input);
    if (!note) {
      throw new ActionError("CONFLICT", "note_revision_conflict");
    }
    return noteResponse(note);
  }),
});

function noteResponse(note: Note): z.output<typeof noteSchema> {
  return { ...note, createdAt: note.createdAt.toISOString(), updatedAt: note.updatedAt.toISOString() };
}

interface NotesContext {
  operation: OperationContext;
  notes: ReturnType<typeof createNotesService>;
}
