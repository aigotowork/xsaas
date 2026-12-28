/** @aiPurpose Persists private email content references, idempotent requests and transport observations. */
import { integer, sqliteTable, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { EmailActivityType, EmailBodyState, EmailDelivery, EmailSubmission } from "../model";
import { createBase64UrlToken, createRandomId } from "../../../runtime/utils/random-token";
import { userTable } from "../../identity/storage/user-schema";

const timestamps = {
  createdAt: integer({ mode: "timestamp_ms" }).$defaultFn(() => new Date()).notNull(),
  updatedAt: integer({ mode: "timestamp_ms" }).$defaultFn(() => new Date()).$onUpdateFn(() => new Date()).notNull(),
};

export const emailConversationTable = sqliteTable("email_conversation", {
  ...timestamps,
  id: text().primaryKey().$defaultFn(() => `econ_${createRandomId()}`),
  mailboxKey: text().notNull(),
  replyToken: text().$defaultFn(() => createBase64UrlToken(16)).notNull(),
  externalAddress: text(),
  subject: text(),
  lastActivityAt: integer({ mode: "timestamp_ms" }).notNull(),
}, (table) => [
  uniqueIndex("email_conversation_reply_token_unique").on(table.replyToken),
  index("email_conversation_mailbox_activity_idx").on(table.mailboxKey, table.lastActivityAt, table.id),
]);

export const emailMessageTable = sqliteTable("email_message", {
  ...timestamps,
  id: text().primaryKey().$defaultFn(() => `emsg_${createRandomId()}`),
  mailboxKey: text().notNull(),
  direction: text().$type<"inbound" | "outbound">().notNull(),
  purpose: text().$type<"support" | "transactional">().notNull(),
  activityType: text().$type<EmailActivityType>(),
  conversationId: text().references(() => emailConversationTable.id),
  ingestToken: text(),
  ingestDedupeKey: text(),
  rawFingerprint: text(),
  envelopeFrom: text(),
  envelopeTo: text(),
  headerFrom: text(),
  replyAddress: text(),
  recipientAddress: text(),
  maskedRecipient: text(),
  matchedUserId: text().references(() => userTable.id, { onDelete: "set null" }),
  sourceKind: text(),
  sourceId: text(),
  requestKey: text(),
  subject: text(),
  rfcMessageId: text(),
  inReplyTo: text(),
  references: text({ mode: "json" }).$type<string[]>().$defaultFn(() => []).notNull(),
  rawKey: text(),
  preparedKey: text(),
  bodyKey: text(),
  bodyState: text().$type<EmailBodyState>().notNull(),
  bodyGeneration: text(),
  parseLeaseUntil: integer({ mode: "timestamp_ms" }),
  parseAttempts: integer().$defaultFn(() => 0).notNull(),
  parseFailureCode: text(),
  submission: text().$type<EmailSubmission>(),
  delivery: text().$type<EmailDelivery>(),
  providerMessageId: text(),
  failureCode: text(),
  sendGeneration: integer().$defaultFn(() => 0).notNull(),
  activeAttemptToken: text(),
  workKind: text().$type<"parse" | "send">(),
  nextWorkAt: integer({ mode: "timestamp_ms" }),
  dispatchAfter: integer({ mode: "timestamp_ms" }),
  dispatchCount: integer().$defaultFn(() => 0).notNull(),
  receivedAt: integer({ mode: "timestamp_ms" }),
  acceptedAt: integer({ mode: "timestamp_ms" }),
  contentExpiresAt: integer({ mode: "timestamp_ms" }).notNull(),
  purgingAt: integer({ mode: "timestamp_ms" }),
  complainedAt: integer({ mode: "timestamp_ms" }),
  // A durable deletion manifest survives partial R2 failures.
  purgeKeys: text({ mode: "json" }).$type<string[]>(),
}, (table) => [
  uniqueIndex("email_message_ingest_token_unique").on(table.ingestToken),
  uniqueIndex("email_message_ingest_dedupe_unique").on(table.ingestDedupeKey),
  index("email_message_conversation_created_idx").on(table.conversationId, table.createdAt, table.id),
  index("email_message_user_created_idx").on(table.matchedUserId, table.createdAt, table.id),
  index("email_message_source_idx").on(table.sourceKind, table.sourceId),
  index("email_message_activity_idx").on(table.activityType, table.createdAt, table.id),
  index("email_message_direction_created_idx").on(table.direction, table.createdAt, table.id),
  index("email_message_submission_created_idx").on(table.submission, table.createdAt, table.id),
  index("email_message_work_idx").on(table.workKind, table.nextWorkAt, table.dispatchAfter),
  index("email_message_expiry_idx").on(table.bodyState, table.contentExpiresAt, table.id),
  index("email_message_rfc_id_idx").on(table.rfcMessageId),
]);

export const emailRequestTable = sqliteTable("email_request", {
  ...timestamps,
  id: text().primaryKey().$defaultFn(() => `ereq_${createRandomId()}`),
  sourceKind: text().notNull(),
  sourceId: text().notNull(),
  requestKey: text().notNull(),
  requestedAt: text().notNull(),
  commandKind: text().$type<"contact" | "reply" | "transactional">().notNull(),
  messageId: text().references(() => emailMessageTable.id, { onDelete: "set null" }),
  originalMessageId: text().notNull(),
  originalConversationId: text(),
  preparedKey: text(),
  acceptedAt: integer({ mode: "timestamp_ms" }).notNull(),
  retiredAt: integer({ mode: "timestamp_ms" }),
}, (table) => [
  uniqueIndex("email_request_source_key_unique").on(table.sourceKind, table.sourceId, table.requestKey),
  index("email_request_accepted_idx").on(table.acceptedAt, table.id),
  index("email_request_message_idx").on(table.messageId),
]);

export const emailAttachmentTable = sqliteTable("email_attachment", {
  ...timestamps,
  id: text().primaryKey().$defaultFn(() => `eatt_${createRandomId()}`),
  messageId: text().notNull().references(() => emailMessageTable.id),
  generation: text().notNull(),
  partOrdinal: integer().notNull(),
  filename: text(),
  contentType: text().notNull(),
  bytes: integer().notNull(),
  disposition: text().$type<"attachment" | "inline">().notNull(),
  contentId: text(),
  bucketKey: text().notNull(),
}, (table) => [
  uniqueIndex("email_attachment_part_unique").on(table.messageId, table.generation, table.partOrdinal),
  index("email_attachment_generation_idx").on(table.messageId, table.generation),
]);

export const emailAttemptTable = sqliteTable("email_attempt", {
  ...timestamps,
  id: text().primaryKey().$defaultFn(() => `etry_${createRandomId()}`),
  messageId: text().notNull().references(() => emailMessageTable.id),
  attemptNo: integer().notNull(),
  claimToken: text().notNull(),
  startedAt: integer({ mode: "timestamp_ms" }).notNull(),
  finishedAt: integer({ mode: "timestamp_ms" }),
  outcome: text().$type<"sending" | "accepted" | "not-accepted" | "unknown">().notNull(),
  providerMessageId: text(),
  errorCode: text(),
  retryAfter: integer({ mode: "timestamp_ms" }),
}, (table) => [
  uniqueIndex("email_attempt_number_unique").on(table.messageId, table.attemptNo),
  uniqueIndex("email_attempt_claim_unique").on(table.claimToken),
  uniqueIndex("email_attempt_provider_unique").on(table.providerMessageId),
  index("email_attempt_outcome_idx").on(table.outcome, table.startedAt),
]);

export const emailDeliveryEventTable = sqliteTable("email_delivery_event", {
  ...timestamps,
  id: text().primaryKey().$defaultFn(() => `eevt_${createRandomId()}`),
  accountId: text().notNull(),
  eventId: text().notNull(),
  providerMessageId: text().notNull(),
  recipient: text().notNull(),
  type: text().$type<"delivered" | "deferred" | "bounced" | "failed" | "rejected" | "complained">().notNull(),
  providerTimestamp: integer({ mode: "timestamp_ms" }).notNull(),
  terminal: integer({ mode: "boolean" }).notNull(),
  reasonCode: text(),
  attemptId: text().references(() => emailAttemptTable.id, { onDelete: "set null" }),
  observedAt: integer({ mode: "timestamp_ms" }).notNull(),
}, (table) => [
  uniqueIndex("email_event_account_id_unique").on(table.accountId, table.eventId),
  index("email_event_provider_recipient_idx").on(table.providerMessageId, table.recipient, table.providerTimestamp),
  index("email_event_attempt_idx").on(table.attemptId, table.providerTimestamp),
  index("email_event_observed_idx").on(table.observedAt, table.id),
]);
