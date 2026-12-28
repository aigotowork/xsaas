/** @aiPurpose Validate this App's note inputs and HTTP representation once for all consumers. */
import { z, minMaxString, maxString } from "@xsaas/saas-server/contracts/validation.ts";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";

import { NOTE_LIST_LIMIT } from "./notes-policy.ts";

const workspaceId = z.string().min(1).max(128);
const id = z.string().min(1).max(128);
const fields = { title: minMaxString({ min: 1, max: 160 }), body: maxString(8000) };

/** @aiPurpose Bound a workspace note listing. @aiUsage Permission is enforced by the injected workspace service before storage is read. */
const listNotesSchema = z.object({ workspaceId });
/** @aiPurpose Validate a new note. @aiUsage The workspace owns the content; callers cannot supply IDs, timestamps or revision. */
export const createNoteSchema = z.object({ workspaceId, ...fields });
/** @aiPurpose Compare a save against the revision the editor read. @aiUsage Stale revisions are refused without overwriting newer content. */
const updateNoteSchema = z.object({ workspaceId, id, ...fields, revision: z.number().int().min(0).max(2_147_483_647) });
/** @aiPurpose Define the serialized note shared by operations and generated clients. @aiUsage Dates cross HTTP as ISO strings. */
export const noteSchema = z.object({ workspaceId, id, ...fields, revision: z.number().int(), createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() });
/** @aiPurpose Keep list response size consistent with the storage bound. @aiUsage Newest notes come first. */
const notesSchema = z.array(noteSchema).max(NOTE_LIST_LIMIT);

export const notesBrowserContract = {
  listNotes: browserOperation({ operationId: "listNotes", auth: "verified", browserHttp: true, serverAction: false, input: listNotesSchema, output: notesSchema }),
  createNote: browserOperation({ operationId: "createNote", auth: "verified", browserHttp: true, serverAction: false, input: createNoteSchema, output: noteSchema }),
  updateNote: browserOperation({ operationId: "updateNote", auth: "verified", browserHttp: true, serverAction: false, input: updateNoteSchema, output: noteSchema }),
};
