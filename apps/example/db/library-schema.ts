import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { teamTable } from "@xsaas/saas-server/modules/teams/storage/team-schema.ts";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import type { LibraryReference } from "../contracts/workspace-library.ts";

export const libraryEntryTable = sqliteTable("example_library_entry", {
  id: text().primaryKey().$defaultFn(() => `lib_${createRandomId()}`).notNull(),
  workspaceId: text().notNull().references(() => teamTable.id, { onDelete: "cascade" }),
  sourceKind: text().$type<LibraryReference["source"]["kind"]>().notNull(),
  sourceId: text().notNull(),
  recordId: text().notNull(),
  contentLocale: text().$type<LibraryReference["contentLocale"]>().notNull(),
  note: text().notNull(),
  createdByUserId: text().references(() => userTable.id, { onDelete: "set null" }),
  createdAt: integer({ mode: "timestamp_ms" }).notNull(),
  updatedAt: integer({ mode: "timestamp_ms" }).notNull(),
  revision: integer().notNull(),
}, (table) => [
  uniqueIndex("example_library_workspace_reference_unique").on(table.workspaceId, table.sourceKind, table.sourceId, table.recordId, table.contentLocale),
  index("example_library_workspace_id_idx").on(table.workspaceId, table.id),
  index("example_library_creator_idx").on(table.createdByUserId),
]);
