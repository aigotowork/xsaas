/** @aiPurpose Durable feature override revisions and append-only operational change history. */
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import type { FeatureKey } from "@xsaas/app/config/features/contracts.ts";
import { FEATURE_OVERRIDE_ACTOR_MAX_LENGTH, FEATURE_OVERRIDE_REASON_MAX_LENGTH } from "@xsaas/app/config/features/contracts.ts";

export const featureOverrideTable = sqliteTable("feature_override", {
  key: text().$type<FeatureKey>().primaryKey(),
  overrideValue: integer({ mode: "boolean" }),
  revision: integer().notNull(),
  updatedAt: text().notNull(),
  updatedByUserId: text({ length: FEATURE_OVERRIDE_ACTOR_MAX_LENGTH }).notNull(),
});

export const featureOverrideChangeTable = sqliteTable("feature_override_change", {
  key: text().$type<FeatureKey>().notNull(),
  revision: integer().notNull(),
  previousValue: integer({ mode: "boolean" }),
  value: integer({ mode: "boolean" }),
  reason: text({ length: FEATURE_OVERRIDE_REASON_MAX_LENGTH }).notNull(),
  // Actor identity survives account deletion; it intentionally has no user foreign key.
  actorId: text({ length: FEATURE_OVERRIDE_ACTOR_MAX_LENGTH }).notNull(),
  changedAt: text().notNull(),
}, (table) => [
  primaryKey({ columns: [table.key, table.revision] }),
  index("feature_override_change_changed_at_idx").on(table.changedAt),
]);
