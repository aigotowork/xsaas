/** @aiPurpose Store the example App's notes without changing any shared module table. */
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { teamTable } from "./historical-identity.ts";

/** @aiPurpose Declare notes owned by a workspace with optimistic save revisions. @aiUsage Aggregated by this App's schema; Drizzle supplies identifiers without SQL defaults. */
export const noteTable = sqliteTable("example_note", {
  id: text().primaryKey().$defaultFn(() => `note_${crypto.randomUUID()}`),
  workspaceId: text().notNull().references(() => teamTable.id),
  title: text({ length: 160 }).notNull(),
  body: text({ length: 8000 }).notNull(),
  revision: integer().notNull().$defaultFn(() => 0),
  createdAt: integer({ mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer({ mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (table) => [index("example_note_workspace_updated_idx").on(table.workspaceId, table.updatedAt)]);
