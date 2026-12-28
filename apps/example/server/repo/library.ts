import "server-only";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { libraryEntryTable } from "../../db/library-schema.ts";
import type { LibraryEntry, LibraryEntryKey } from "../../contracts/workspace-library.ts";
import type { LibraryRepo } from "../library/index.ts";

export function createLibraryRepo({ db }: { db: ReturnType<typeof getDB> }): LibraryRepo {
  return {
    async list({ workspaceId, cursor, limit }) {
      const rows = await db.select().from(libraryEntryTable).where(and(eq(libraryEntryTable.workspaceId, workspaceId), cursor ? gt(libraryEntryTable.id, cursor) : undefined)).orderBy(asc(libraryEntryTable.id)).limit(limit + 1);
      const entries = rows.slice(0, limit).map(projectRow);
      return { entries, nextCursor: rows.length > limit ? entries[entries.length - 1].id : null };
    },
    async find(input) {
      const [row] = await db.select().from(libraryEntryTable).where(entrySelector(input)).limit(1);
      return row ? projectRow(row) : null;
    },
    async findReference({ workspaceId, reference }) {
      const [row] = await db.select().from(libraryEntryTable).where(and(eq(libraryEntryTable.workspaceId, workspaceId), eq(libraryEntryTable.sourceKind, reference.source.kind), eq(libraryEntryTable.sourceId, reference.source.sourceId), eq(libraryEntryTable.recordId, reference.source.recordId), eq(libraryEntryTable.contentLocale, reference.contentLocale))).limit(1);
      return row ? projectRow(row) : null;
    },
    async create({ workspaceId, reference, note, actorId, now }) {
      const [row] = await db.insert(libraryEntryTable).values({ workspaceId, sourceKind: reference.source.kind, sourceId: reference.source.sourceId, recordId: reference.source.recordId, contentLocale: reference.contentLocale, note, createdByUserId: actorId, createdAt: now, updatedAt: now, revision: 1 })
        .onConflictDoNothing({ target: [libraryEntryTable.workspaceId, libraryEntryTable.sourceKind, libraryEntryTable.sourceId, libraryEntryTable.recordId, libraryEntryTable.contentLocale] }).returning();
      return row ? projectRow(row) : null;
    },
    async update({ workspaceId, entryId, expectedRevision, note, now }) {
      const [row] = await db.update(libraryEntryTable).set({ note, updatedAt: now, revision: sql`${libraryEntryTable.revision} + 1` }).where(and(entrySelector({ workspaceId, entryId }), eq(libraryEntryTable.revision, expectedRevision))).returning();
      return row ? projectRow(row) : null;
    },
    async delete({ workspaceId, entryId, expectedRevision }) {
      const rows = await db.delete(libraryEntryTable).where(and(entrySelector({ workspaceId, entryId }), eq(libraryEntryTable.revision, expectedRevision))).returning({ id: libraryEntryTable.id });
      return rows.length === 1;
    },
  };
}

function entrySelector({ workspaceId, entryId }: LibraryEntryKey) {
  return and(eq(libraryEntryTable.workspaceId, workspaceId), eq(libraryEntryTable.id, entryId));
}

function projectRow(row: typeof libraryEntryTable.$inferSelect): LibraryEntry {
  return { id: row.id, workspaceId: row.workspaceId, reference: { source: { kind: row.sourceKind, sourceId: row.sourceId, recordId: row.recordId }, contentLocale: row.contentLocale }, note: row.note, createdByUserId: row.createdByUserId, createdAt: row.createdAt, updatedAt: row.updatedAt, revision: row.revision };
}
