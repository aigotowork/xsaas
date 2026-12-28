/** @aiPurpose Define semantic email persistence, atomic attempt claims and bounded maintenance operations. */
import type { EmailActivityRecord, EmailActivityType, EmailAttachment, EmailCommand, EmailConversation, EmailDelivery, EmailAttempt, EmailInboxRecord, EmailMessage, EmailProviderObservation, EmailRequest, EmailRequestKey, EmailSubmission, EmailWorkKind } from "@xsaas/saas-server/modules/email/model.ts";

export interface OutboundEmailAcceptance {
  command: EmailCommand;
  commandKind: EmailRequest["commandKind"];
  purpose: "support" | "transactional";
  activityType: EmailActivityType;
  preparedKey: string;
  bodyKey: string | null;
  senderAddress: string;
  recipientAddress: string;
  maskedRecipient: string;
  userId: string | null;
  subject: string;
  replyAddress: string | null;
  conversationId: string | null;
  replyToken: string | null;
  inReplyTo: string | null;
  references: string[];
  contentExpiresAt: Date;
  simulated: boolean;
  now: Date;
}

export interface InboundEmailAcceptance {
  replyToken: string;
  ingestToken: string;
  ingestDedupeKey: string;
  rawFingerprint: string;
  envelopeFrom: string | null;
  envelopeTo: string;
  rawKey: string;
  receivedAt: Date;
  contentExpiresAt: Date;
  now: Date;
}

export type ParsedAttachmentWrite = Omit<EmailAttachment, "id" | "createdAt" | "updatedAt">;

export interface InboundParseCommit {
  messageId: string;
  generation: string;
  parseLeaseUntil: Date;
  parseAttempts: number;
  targetConversationId: string;
  headerFrom: string | null;
  replyAddress: string | null;
  matchedUserId: string | null;
  subject: string | null;
  originalConversationId: string | null;
  externalAddress: string | null;
  rfcMessageId: string | null;
  inReplyTo: string | null;
  references: string[];
  bodyKey: string;
  attachments: ParsedAttachmentWrite[];
  now: Date;
}

export interface EmailRetryExpectation {
  messageId: string;
  kind: EmailWorkKind;
  bodyState: EmailMessage["bodyState"];
  submission: EmailSubmission | null;
  now: Date;
}

export interface EmailRepo {
  findRequest(input: EmailRequestKey): Promise<EmailRequest | null>;
  findMessage(input: { messageId: string }): Promise<EmailMessage | null>;
  findConversation(input: { conversationId: string }): Promise<EmailConversation | null>;
  findInboundByDedupeKey(input: { ingestDedupeKey: string }): Promise<EmailMessage | null>;
  /** Commits the message, immutable request and conversation change together; an uncertain response remains recoverable by request key. */
  acceptOutboundEmail(input: OutboundEmailAcceptance): Promise<EmailMessage>;
  /** Claims the pending generation and inserts its attempt in one batch; a loser returns null and either write failure rolls back both. */
  claimOutboundAttempt(input: { messageId: string; sendGeneration: number; claimToken: string; now: Date }): Promise<{ attemptNo: number } | null>;
  /** Settles only the original sending/unknown claim, including a late result after recovery; message and attempt change together. */
  finishOutboundAttempt(input: {
    messageId: string; claimToken: string; outcome: "accepted" | "not-accepted" | "unknown";
    submission: EmailSubmission; providerMessageId: string | null; failureCode: string | null;
    attemptErrorCode: string | null; retryAt: Date | null; now: Date;
  }): Promise<void>;
  markPendingSendExpired(input: { messageId: string; now: Date }): Promise<void>;
  recordAcceptedOutboundWakeup(input: { messageId: string; now: Date; dispatchAfter: Date }): Promise<void>;
  acceptInboundEmail(input: InboundEmailAcceptance): Promise<void>;
  recordInitialParseWakeup(input: { messageId: string; now: Date; dispatchAfter: Date }): Promise<void>;
  claimInboundParse(input: { messageId: string; now: Date; leaseUntil: Date }): Promise<EmailMessage | null>;
  /** Commits only the matching lease/generation; attachments, stale-row cleanup and conversation projection share that batch. */
  commitInboundParse(input: InboundParseCommit): Promise<boolean>;
  failInboundParse(input: { messageId: string; parseLeaseUntil: Date; parseAttempts: number; code: string; retryAt: Date | null; now: Date }): Promise<void>;
  findConversationByReplyToken(input: { replyToken: string; mailboxKey: string }): Promise<EmailConversation | null>;
  findThreadConversations(input: { rfcMessageIds: string[]; mailboxKey: string }): Promise<Array<Pick<EmailConversation, "id" | "externalAddress">>>;
  listInbox(input: { mailboxKey: string; attentionOnly: boolean; boundary: { id: string; at: number } | null; limit: number }): Promise<EmailInboxRecord[]>;
  listConversationMessages(input: { conversationId: string; mailboxKey: string; boundary: { id: string; at: number } | null; limit: number }): Promise<EmailMessage[]>;
  findAttachment(input: { attachmentId: string; messageId: string; generation: string }): Promise<EmailAttachment | null>;
  listMessageAttachments(input: { messageId: string; generation: string }): Promise<Array<Pick<EmailAttachment, "id" | "filename" | "contentType" | "bytes" | "disposition" | "contentId">>>;
  listOutboundActivity(input: {
    after: Date; before: Date; limit: number; boundary: { id: string; createdAt: Date } | null;
    activityType: EmailActivityType | null; submission: EmailSubmission | null; delivery: EmailDelivery | null;
  }): Promise<EmailActivityRecord[]>;
  listOutboundAttempts(input: { messageId: string }): Promise<Array<Pick<EmailAttempt, "attemptNo" | "startedAt" | "finishedAt" | "outcome" | "providerMessageId" | "errorCode">>>;
  countFailures(): Promise<{ parse: number; notAccepted: number; unknown: number }>;
  recordProviderEvent(input: { event: EmailProviderObservation; recipient: string; now: Date }): Promise<{ state: "recorded" | "duplicate" | "unmatched" }>;
  reconcileProviderDelivery(input: { providerMessageId: string; now: Date }): Promise<void>;
  listStaleOutbound(input: { before: Date; limit: number }): Promise<EmailMessage[]>;
  failExhaustedInboundParses(input: { now: Date; limit: number }): Promise<void>;
  listReadyWork(input: { now: Date; limit: number }): Promise<EmailMessage[]>;
  recordWorkWakeup(input: { messageId: string; kind: EmailWorkKind; now: Date; dispatchAfter: Date }): Promise<void>;
  scheduleRetry(input: EmailRetryExpectation): Promise<boolean>;
  listExpiredContent(input: { now: Date; limit: number }): Promise<EmailMessage[]>;
  pruneExpiredMessages(input: { before: Date; limit: number }): Promise<void>;
  pruneRetiredMetadata(input: { before: Date; limit: number }): Promise<void>;
  /** Ready owns a durable manifest; purging reports a competing freeze without authorizing deletion. */
  freezeContentForPurge(input: { message: EmailMessage; now: Date }): Promise<{ state: "ready"; keys: string[] } | { state: "purging" } | { state: "expired" } | { state: "conflict" }>;
  completeContentPurge(input: { messageId: string; conversationId: string | null; now: Date }): Promise<void>;
  countActiveParses(input: { now: Date }): Promise<number>;
  findReferencedContentKeys(input: { keys: string[] }): Promise<string[]>;
}
