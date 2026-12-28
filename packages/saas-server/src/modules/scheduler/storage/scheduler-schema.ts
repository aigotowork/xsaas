/** @aiPurpose Own durable scheduler job persistence and its existing deduplication boundary. */
import { sqliteTable, integer, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { commonColumns } from "@xsaas/saas-server/runtime/storage/common-columns.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import type { ScheduledJobPayload, ScheduledJobType } from "../jobs";

export const scheduledJobTable = sqliteTable("scheduled_job", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `sjob_${createRandomId()}`).notNull(),
  type: text().$type<ScheduledJobType>().notNull(),
  dedupeKey: text().notNull(),
  payload: text({ mode: "json" }).$type<ScheduledJobPayload>().notNull(),
  runAt: integer({ mode: "timestamp" }).notNull(),
}, (table) => ([
  index("scheduled_job_run_at_idx").on(table.runAt),
  uniqueIndex("scheduled_job_type_dedupe_key_unique").on(table.type, table.dedupeKey),
]));
