/** @aiPurpose Persist notes only in the Fieldnotes's request D1 session. */
import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { noteTable } from "../../db/schema.ts";
import { NOTE_LIST_LIMIT } from "../../contracts/notes-policy.ts";
import type { NotesRepository } from "./contracts.ts";

/** @aiPurpose Bind workspace-scoped reads and atomic revision updates. @aiUsage Use this App's primary D1 session; a failed compare leaves the existing note untouched. */
export function createNotesRepository({ db }: { db: DrizzleD1Database }) : NotesRepository {
  return {
    list: ({ workspaceId }) => db.select().from(noteTable).where(eq(noteTable.workspaceId, workspaceId))
      .orderBy(desc(noteTable.updatedAt), desc(noteTable.id)).limit(NOTE_LIST_LIMIT),
    async create({ workspaceId, title, body, now }) {
      const [note] = await db.insert(noteTable).values({ workspaceId, title, body, createdAt: now, updatedAt: now }).returning();
      if (!note) {
        throw new Error("note_insert_failed");
      }
      return note;
    },
    async update({ workspaceId, id, title, body, revision, now }) {
      const [note] = await db.update(noteTable).set({ title, body, updatedAt: now, revision: sql`${noteTable.revision} + 1` })
        .where(and(eq(noteTable.workspaceId, workspaceId), eq(noteTable.id, id), eq(noteTable.revision, revision))).returning();
      return note ?? null;
    },
  };
}
