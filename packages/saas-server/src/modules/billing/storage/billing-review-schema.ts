/** @aiPurpose Store append-only staff review decisions independently of payment and settlement facts. */
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";

// Reviews record staff decisions; the referenced payment and usage facts retain their authority.
export const billingReviewTable = sqliteTable(
  "billing_review",
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => `br_${createRandomId()}`)
      .notNull(),
    subjectKind: text().notNull(),
    subjectId: text().notNull(),
    scopeKey: text().notNull(),
    workspaceId: text().notNull(),
    resourceKind: text(),
    resourceId: text(),
    actorId: text().notNull(),
    requestKey: text().notNull(),
    parameters: text().notNull(),
    reason: text().notNull(),
    decision: text().notNull(),
    result: text().notNull(),
    linkedActionKind: text(),
    linkedActionId: text(),
    createdAt: integer().notNull(),
  },
  (table) => [
    uniqueIndex("billing_review_actor_request").on(
      table.actorId,
      table.requestKey,
    ),
    index("billing_review_subject_created").on(
      table.subjectKind,
      table.subjectId,
      table.createdAt,
      table.id,
    ),
    index("billing_review_scope_created").on(
      table.scopeKey,
      table.createdAt,
      table.id,
    ),
    index("billing_review_created").on(table.createdAt, table.id),
  ],
);
