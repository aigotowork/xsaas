/** @aiPurpose Defines email acceptance, inbox, activity and trusted worker contracts. */
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { emailSendJobPayloadSchema } from "./transactional-payload";
import type { EmailConversationInput, EmailInboxInput } from "@xsaas/saas-server/modules/communications/schemas/email-inbox.schema.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { EmailActivityType, EmailBodyState, EmailCommand, EmailDelivery, EmailProviderObservation, EmailRequestKey, EmailSource, EmailSubmission } from "./model";

export type { EmailActivityType, EmailBodyState, EmailCommand, EmailDelivery, EmailRequestKey, EmailSource, EmailSubmission } from "./model";

export const EMAIL_TEMPLATE_TYPES = {
  EMAIL_VERIFICATION: "email-verification",
  PASSWORD_RESET: "password-reset",
  TEAM_INVITATION: "team-invitation",
  BAN_NOTICE: "ban-notice",
  UNBAN_NOTICE: "unban-notice",
} as const;

export type EmailSendJobPayload = z.output<typeof emailSendJobPayloadSchema>;

type EmailRecipient = { kind: "user"; userId: string } | { kind: "external"; address: string };
export interface EmailContent { subject: string; text: string }

export interface EmailReceipt {
  messageId: string;
  conversationId: string | null;
  acceptedAt: string;
  submission: EmailSubmission;
  delivery: EmailDelivery;
  queue: "pending" | "dispatched";
  providerMessageId: string | null;
  failureCode: string | null;
}
export interface EmailAdmission { disposition: "created" | "replayed"; receipt: EmailReceipt }
export type EmailRequestLookup =
  | { state: "found"; receipt: EmailReceipt }
  | { state: "retired"; messageId: string; conversationId: string | null; acceptedAt: string; retiredAt: string }
  | { state: "not-found" };
export interface SendEmailInput extends EmailCommand { recipient: EmailRecipient; content: EmailContent }
export interface ReplyToEmailInput extends EmailCommand { inboundMessageId: string; text: string }
export interface TransactionalEmailInput extends EmailCommand {
  payload: EmailSendJobPayload;
  contentExpiresAt: string | null;
}
interface EmailAttachmentInfo {
  id: string;
  filename: string | null;
  contentType: string;
  bytes: number;
  disposition: "attachment" | "inline";
  contentId: string | null;
}
export interface EmailMessageView {
  messageId: string;
  conversationId: string;
  direction: "inbound" | "outbound";
  receivedAt: string | null;
  subject: string | null;
  envelopeFrom: string | null;
  envelopeTo: string | null;
  headerFrom: string | null;
  replyAddress: string | null;
  recipientAddress: string | null;
  matchedUserId: string | null;
  source: EmailSource | null;
  bodyState: EmailBodyState;
  text: string | null;
  attachments: EmailAttachmentInfo[];
  receipt: EmailReceipt | null;
}
export interface EmailInboxItem {
  conversationId: string;
  latestMessageId: string;
  subject: string | null;
  externalAddress: string | null;
  lastActivityAt: string;
  needsAttention: boolean;
}
export interface EmailActivityItem { type: EmailActivityType; createdAt: string; maskedRecipient: string; receipt: EmailReceipt }
export interface EmailProviderEvent extends EmailProviderObservation {
  subscriptionId: string;
  domain: string;
  schemaVersion: 1;
}
export interface EmailAttemptView {
  attemptNo: number;
  startedAt: string;
  finishedAt: string | null;
  outcome: "sending" | "accepted" | "not-accepted" | "unknown";
  providerMessageId: string | null;
  failureCode: string | null;
}
interface EmailPageInput { cursor: string | null; limit: number }
export interface EmailActivityInput extends EmailPageInput {
  type: EmailActivityType | null;
  submission: EmailSubmission | null;
  delivery: EmailDelivery | null;
  createdAfter: string;
  createdBefore: string;
}
export interface EmailContentInput {
  messageId: string;
  content: { kind: "raw" } | { kind: "attachment"; attachmentId: string };
}
export interface EmailContentStream {
  stream: ReadableStream<Uint8Array>;
  contentType: string;
  downloadName: string | null;
  bytes: number;
}
export interface IngestEmailInput {
  envelopeFrom: string | null;
  envelopeTo: string;
  receivedAt: string;
  rawBytesHint: number;
  raw: ReadableStream<Uint8Array>;
}
export const EMAIL_LOCAL_CHECK_KEYS = ["from", "support-reply-address", "email-binding", "r2-binding", "queue-binding"] as const;
export const EMAIL_REMOTE_CHECK_KEYS = ["sending-domain", "routing-rule", "subaddressing", "event-subscription"] as const;
export type EmailLocalCheckKey = typeof EMAIL_LOCAL_CHECK_KEYS[number];
export type EmailRemoteCheckKey = typeof EMAIL_REMOTE_CHECK_KEYS[number];
export interface EmailDiagnosticView {
  mode: "local-simulation" | "remote-capable";
  localChecks: Array<{ key: EmailLocalCheckKey; state: "present" | "missing" | "invalid" }>;
  remoteChecks: Array<{ key: EmailRemoteCheckKey; state: "unverified" | "verified" | "failed"; checkedAt: string | null }>;
  failures: { parse: number; notAccepted: number; unknown: number };
  providerConsoleUrl: string;
}

/** Trusted callers authorize the actor and preserve source, key and original requestedAt. */
export interface EmailSender {
  sendEmail(input: SendEmailInput): Promise<EmailAdmission>;
  replyToEmail(input: ReplyToEmailInput): Promise<EmailAdmission>;
  findEmailRequest(input: EmailRequestKey): Promise<EmailRequestLookup>;
}
export interface TransactionalEmailSender {
  submitTransactionalEmail(input: TransactionalEmailInput): Promise<EmailAdmission>;
  /** BetterAuth owns issuance; preserve its token, operation and absolute proof expiry. */
  sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void>;
  sendVerificationEmail(input: VerificationEmailInput): Promise<void>;
  sendTeamInvitationEmail(input: TeamInvitationEmailInput): Promise<void>;
  sendBanNoticeEmail(input: BanNoticeEmailInput): Promise<void>;
  sendUnbanNoticeEmail(input: UnbanNoticeEmailInput): Promise<void>;
}
/** Admin adapters must guard every invocation before exposing support content or metadata. */
export interface EmailReader {
  listEmailConversations(input: EmailInboxInput): Promise<{ items: EmailInboxItem[]; nextCursor: string | null }>;
  getEmailConversation(input: EmailConversationInput): Promise<{ items: EmailMessageView[]; nextCursor: string | null }>;
  getEmailMessage(input: { messageId: string }): Promise<EmailMessageView>;
  openEmailContent(input: EmailContentInput): Promise<EmailContentStream>;
  listEmailActivity(input: EmailActivityInput): Promise<{ items: EmailActivityItem[]; nextCursor: string | null }>;
  getEmailReceipt(input: { messageId: string }): Promise<EmailReceipt>;
  getEmailAttempts(input: { messageId: string }): Promise<{ items: EmailAttemptView[] }>;
  getEmailDiagnostics(): Promise<EmailDiagnosticView>;
}
export interface EmailReceiver {
  ingestEmail(input: IngestEmailInput): Promise<EmailIngestResult>;
}
export interface EmailIngestResult { disposition: "stored" | "duplicate"; messageId: string; conversationId: string }
/** Only a trusted platform queue producer may supply delivery observations. */
export interface EmailDeliveryEvents {
  recordEmailDeliveryEvent(input: { event: EmailProviderEvent }): Promise<{ state: "recorded" | "duplicate" | "unmatched" }>;
  handleEmailSendingEvent(input: { body: unknown }): Promise<void>;
}
export interface EmailContentAdministration {
  retryEmailWork(input: { messageId: string; kind: "parse" | "send" }): Promise<{ state: "scheduled" | "refused"; reason: string | null }>;
  deleteEmailContent(input: { messageId: string }): Promise<{ state: "purging" | "expired" }>;
}
export interface EmailMaintenance {
  recoverEmailWork(input?: { now?: Date }): Promise<{ dispatched: number; unknown: number }>;
  runEmailRetention(input?: { now?: Date }): Promise<{ contentsExpired: number; orphansDeleted: number }>;
}
/** Queue re-entry never creates a second send right for a sending/unknown attempt. */
export interface EmailWorker {
  parseInboundEmail(input: { messageId: string }): Promise<{ state: "completed" | "held" | "failed" }>;
  dispatchEmail(input: { messageId: string }): Promise<void>;
  acceptLegacyEmail(input: { payload: EmailSendJobPayload; queueMessageId: string; requestedAt: string }): Promise<void>;
}
export interface EmailAdministration extends EmailSender, EmailReader, EmailContentAdministration {}
export interface EmailService {
  sender: EmailSender;
  transactional: TransactionalEmailSender;
  reader: EmailReader;
  receiver: EmailReceiver;
  events: EmailDeliveryEvents;
  maintenance: EmailMaintenance;
  worker: EmailWorker;
  admin: EmailAdministration;
}
interface LocalizedTransactionalInput {
  email: string; locale?: Locale; operation: EmailCommand; contentExpiresAt: string;
}
export interface PasswordResetEmailInput extends LocalizedTransactionalInput { resetToken: string; username: string }
export interface VerificationEmailInput extends LocalizedTransactionalInput { verificationToken: string; username: string }
export interface TeamInvitationEmailInput extends LocalizedTransactionalInput { invitationToken: string; teamName: string; inviterName: string }
export interface BanNoticeEmailInput {
  email: string; username: string; externalReason?: string; subscriptionCancelled: boolean; operation: EmailCommand;
}
export interface UnbanNoticeEmailInput {
  email: string; username: string; externalReason?: string; cancelledSubscriptionCount: number; operation: EmailCommand;
}
export interface PreparedEmailMessage {
  to: string; from: string | { email: string; name: string }; replyTo?: string;
  subject: string; text: string; html?: string; headers: Record<string, string>;
}
export type EmailTransportResult =
  | { kind: "accepted"; providerMessageId: string }
  | { kind: "not-accepted"; code: string; retryAfterSeconds: number | null }
  | { kind: "unknown"; code: string }
  | { kind: "simulated" };
