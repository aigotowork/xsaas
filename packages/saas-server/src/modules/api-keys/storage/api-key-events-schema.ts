/** @aiPurpose Immutable credential history, independent of key and account retention. */
import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { API_KEY_NAME_MAX_LENGTH } from "@xsaas/app/config/constants.ts";

import { API_KEY_AUDIT_ID_MAX_LENGTH, API_KEY_AUDIT_REASON_MAX_LENGTH, type ApiKeyAuditEventInput } from "../audit-contracts";

export const apiKeyEventTable = sqliteTable("api_key_event", {
  id: text({ length: API_KEY_AUDIT_ID_MAX_LENGTH }).primaryKey(),
  occurredAt: text().notNull(),
  // No foreign keys: credential, owner and team deletion must preserve history.
  keyId: text({ length: API_KEY_AUDIT_ID_MAX_LENGTH }),
  userId: text({ length: API_KEY_AUDIT_ID_MAX_LENGTH }),
  teamId: text({ length: API_KEY_AUDIT_ID_MAX_LENGTH }),
  keyName: text({ length: API_KEY_NAME_MAX_LENGTH }),
  keyPrefix: text({ length: 32 }),
  last4: text({ length: 8 }),
  keyCreatedAt: text(),
  keyExpiresAt: text(),
  actorKind: text({ length: 16 }).$type<ApiKeyAuditEventInput["actorKind"]>().notNull(),
  actorId: text({ length: API_KEY_AUDIT_ID_MAX_LENGTH }),
  event: text({ length: 32 }).$type<ApiKeyAuditEventInput["event"]>().notNull(),
  beforeScopes: text({ mode: "json" }).$type<string[] | null>(),
  afterScopes: text({ mode: "json" }).$type<string[] | null>(),
  reason: text({ length: API_KEY_AUDIT_REASON_MAX_LENGTH }),
}, (table) => [
  index("api_key_event_key_time_idx").on(table.keyId, table.occurredAt),
  index("api_key_event_user_time_idx").on(table.userId, table.occurredAt),
  index("api_key_event_team_time_idx").on(table.teamId, table.occurredAt),
  index("api_key_event_time_idx").on(table.occurredAt),
]);
