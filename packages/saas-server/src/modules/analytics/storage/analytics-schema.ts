/** @aiPurpose Persists revocable attribution, bounded delivery work and source-context associations. */
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { AnalyticsEvent, AnalyticsSourceSurface } from "../contracts";
import type { AnalyticsDeliveryState } from "@xsaas/saas-server/modules/analytics/model/index.ts";
import { createRandomId } from "../../../runtime/utils/random-token";

export const analyticsContextTable = sqliteTable("analytics_context", {
  id: text().primaryKey().$defaultFn(createRandomId),
  token: text().notNull(),
  userId: text(),
  clientId: text(),
  sessionId: text(),
  consentRevision: text().notNull(),
  capturedAt: integer().notNull(),
  expiresAt: integer().notNull(),
  revokedAt: integer(),
  purgeAt: integer().notNull(),
}, (table) => [
  uniqueIndex("analytics_context_token_unique").on(table.token),
  index("analytics_context_expiry_idx").on(table.expiresAt),
  index("analytics_context_purge_idx").on(table.purgeAt),
]);

export const analyticsOutboxTable = sqliteTable("analytics_outbox", {
  id: text().primaryKey().$defaultFn(createRandomId),
  sourceKey: text().notNull(),
  eventName: text().notNull(),
  event: text({ mode: "json" }).$type<AnalyticsEvent>(),
  sourceSurface: text().$type<AnalyticsSourceSurface>().notNull(),
  contextId: text(),
  consentRevision: text(),
  occurredAt: integer().notNull(),
  createdAt: integer().notNull(),
  updatedAt: integer().notNull(),
  mappingVersion: integer().notNull(),
  state: text().$type<AnalyticsDeliveryState>().notNull(),
  reason: text(),
  attempts: integer().notNull(),
  nextAttemptAt: integer(),
  dispatchAfter: integer(),
  claimToken: text(),
  claimUntil: integer(),
  diagnosticUntil: integer().notNull(),
  purgeAt: integer().notNull(),
}, (table) => [
  uniqueIndex("analytics_outbox_source_unique").on(table.eventName, table.sourceKey),
  index("analytics_outbox_due_idx").on(table.nextAttemptAt, table.dispatchAfter),
  index("analytics_outbox_claim_idx").on(table.claimUntil),
  index("analytics_outbox_diagnostic_idx").on(table.diagnosticUntil),
  index("analytics_outbox_purge_idx").on(table.purgeAt),
  index("analytics_outbox_context_idx").on(table.contextId),
]);

export const analyticsSourceContextTable = sqliteTable("analytics_source_context", {
  id: text().primaryKey().$defaultFn(createRandomId),
  sourceKey: text().notNull(),
  contextId: text().notNull(),
  expiresAt: integer().notNull(),
}, (table) => [
  uniqueIndex("analytics_source_context_key_unique").on(table.sourceKey),
  index("analytics_source_context_expiry_idx").on(table.expiresAt),
]);

