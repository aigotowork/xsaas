/** @aiPurpose Own email state vocabulary and persistence-independent row projections. */

export type EmailSubmission = "pending" | "sending" | "accepted" | "not-accepted" | "unknown" | "simulated";
export type EmailDelivery = "unobserved" | "deferred" | "delivered" | "bounced" | "failed" | "rejected" | "conflicting";
export type EmailBodyState = "pending" | "ready" | "parse-failed" | "purging" | "expired";
export type EmailActivityType = "email-verification" | "password-reset" | "team-invitation" | "ban-notice" | "unban-notice" | "support-contact" | "support-reply";
export type EmailWorkKind = "parse" | "send";

export interface EmailMessage {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  mailboxKey: string;
  direction: "inbound" | "outbound";
  purpose: "support" | "transactional";
  activityType: EmailActivityType | null;
  conversationId: string | null;
  ingestToken: string | null;
  ingestDedupeKey: string | null;
  rawFingerprint: string | null;
  envelopeFrom: string | null;
  envelopeTo: string | null;
  headerFrom: string | null;
  replyAddress: string | null;
  recipientAddress: string | null;
  maskedRecipient: string | null;
  matchedUserId: string | null;
  sourceKind: string | null;
  sourceId: string | null;
  requestKey: string | null;
  subject: string | null;
  rfcMessageId: string | null;
  inReplyTo: string | null;
  references: string[];
  rawKey: string | null;
  preparedKey: string | null;
  bodyKey: string | null;
  bodyState: EmailBodyState;
  bodyGeneration: string | null;
  parseLeaseUntil: Date | null;
  parseAttempts: number;
  parseFailureCode: string | null;
  submission: EmailSubmission | null;
  delivery: EmailDelivery | null;
  providerMessageId: string | null;
  failureCode: string | null;
  sendGeneration: number;
  activeAttemptToken: string | null;
  workKind: EmailWorkKind | null;
  nextWorkAt: Date | null;
  dispatchAfter: Date | null;
  dispatchCount: number;
  receivedAt: Date | null;
  acceptedAt: Date | null;
  contentExpiresAt: Date;
  purgingAt: Date | null;
  complainedAt: Date | null;
  purgeKeys: string[] | null;
}

export interface EmailConversation {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  mailboxKey: string;
  replyToken: string;
  externalAddress: string | null;
  subject: string | null;
  lastActivityAt: Date;
}

export interface EmailRequest {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  sourceKind: string;
  sourceId: string;
  requestKey: string;
  requestedAt: string;
  commandKind: "contact" | "reply" | "transactional";
  messageId: string | null;
  originalMessageId: string;
  originalConversationId: string | null;
  preparedKey: string | null;
  acceptedAt: Date;
  retiredAt: Date | null;
}

export interface EmailAttachment {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  messageId: string;
  generation: string;
  partOrdinal: number;
  filename: string | null;
  contentType: string;
  bytes: number;
  disposition: "attachment" | "inline";
  contentId: string | null;
  bucketKey: string;
}

export interface EmailAttempt {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  messageId: string;
  attemptNo: number;
  claimToken: string;
  startedAt: Date;
  finishedAt: Date | null;
  outcome: "sending" | "accepted" | "not-accepted" | "unknown";
  providerMessageId: string | null;
  errorCode: string | null;
  retryAfter: Date | null;
}

export interface EmailDeliveryEvent {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  accountId: string;
  eventId: string;
  providerMessageId: string;
  recipient: string;
  type: "delivered" | "deferred" | "bounced" | "failed" | "rejected" | "complained";
  providerTimestamp: Date;
  terminal: boolean;
  reasonCode: string | null;
  attemptId: string | null;
  observedAt: Date;
}

export interface EmailInboxRecord {
  conversation: Pick<EmailConversation, "id" | "subject" | "externalAddress" | "lastActivityAt">;
  latestMessageId: string;
  needsAttention: boolean;
}

export type EmailActivityRecord = Pick<EmailMessage, "id" | "createdAt" | "acceptedAt" | "conversationId" | "activityType" | "maskedRecipient" | "submission" | "delivery" | "dispatchCount" | "providerMessageId" | "failureCode">;

export interface EmailSource {
  kind: string;
  id: string;
}

export interface EmailRequestKey {
  source: EmailSource;
  requestKey: string;
}

export interface EmailCommand extends EmailRequestKey {
  requestedAt: string;
}

export interface EmailProviderObservation {
  accountId: string;
  eventId: string;
  providerMessageId: string;
  recipient: string;
  occurredAt: string;
  type: EmailDeliveryEvent["type"];
  terminal: boolean;
  reasonCode: string | null;
}
