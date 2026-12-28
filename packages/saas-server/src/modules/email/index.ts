/** @aiPurpose Expose native email capabilities and explicit adapters. */
export type {
  EmailSendJobPayload, EmailRequestKey, EmailCommand, EmailContent, EmailSubmission,
  EmailDelivery, EmailBodyState, EmailActivityType, EmailReceipt, EmailAdmission,
  EmailRequestLookup, SendEmailInput, ReplyToEmailInput, TransactionalEmailInput,
  EmailMessageView, EmailInboxItem, EmailActivityItem, EmailAttemptView, EmailActivityInput,
  EmailContentInput, EmailContentStream, IngestEmailInput, EmailProviderEvent, EmailDiagnosticView,
  EmailLocalCheckKey, EmailRemoteCheckKey,
  EmailSender, TransactionalEmailSender, EmailReader, EmailReceiver, EmailIngestResult,
  EmailDeliveryEvents, EmailContentAdministration, EmailMaintenance, EmailWorker,
  EmailAdministration, EmailService, PasswordResetEmailInput, VerificationEmailInput,
  TeamInvitationEmailInput, BanNoticeEmailInput, UnbanNoticeEmailInput, PreparedEmailMessage,
  EmailTransportResult,
} from "./contracts";
export { EMAIL_TEMPLATE_TYPES, EMAIL_LOCAL_CHECK_KEYS, EMAIL_REMOTE_CHECK_KEYS } from "./contracts";
export type { EmailDependencies } from "./ports";
export { createEmailService } from "./service";
export type { EmailConversation, EmailMessage, EmailProviderObservation, EmailSource } from "./model";
export { createCloudflareEmailTransport } from "./outbound/cloudflare";
export { handleEmailMessage } from "./inbound/worker";
export { renderTransactionalEmail } from "./outbound/templates";
export { createLocalEmailLogger } from "./outbound/local";
