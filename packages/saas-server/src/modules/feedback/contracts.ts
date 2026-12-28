/** @aiPurpose Define feedback capabilities and required effects without choosing infrastructure. */
import type { EmailSender, EmailRequestLookup } from "@xsaas/saas-server/modules/email/index.ts";

import type { NotificationPublisher, Publication } from "@xsaas/saas-server/modules/notifications/index.ts";

import type { FeedbackRepo } from "@xsaas/saas-server/modules/feedback/repository/index.ts";
import type { ContactFeedbackInput } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import type { SubmitFeedbackCommand, FeedbackDetail, FeedbackPage, ListFeedbackInput, SetFeedbackHandlingInput, FeedbackContactChannel, FeedbackContactState } from "./model/index";

export type FeedbackContactCommand = ContactFeedbackInput["command"];

export interface FeedbackContactReceipt {
  contactId: string;
  requestKey: string;
  actorUserId: string;
  createdAt: Date;
  channel: FeedbackContactChannel;
  acceptance:
    | { state: Extract<FeedbackContactState, "unconfirmed">; code: string | null }
    | { state: Extract<FeedbackContactState, "accepted">; targetId: string }
    | { state: Extract<FeedbackContactState, "rejected">; code: string };
  target:
    | { state: "unavailable" }
    | { channel: "email"; result: EmailRequestLookup }
    | { channel: "notification"; result: Publication | null };
}

export interface FeedbackContactPage {
  entries: FeedbackContactReceipt[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface FeedbackContactAttempt extends FeedbackContactReceipt {
  /** True means only the previous acceptance was recovered; this invocation's content was not submitted. */
  replayed: boolean;
}

/** @aiPurpose Contact a feedback submitter and recover retained channel evidence. @aiUsage Every operation resolves current authorization; the application supplies storage and native channel capabilities. */
export interface FeedbackContactService {
  contactFeedbackSubmitter(input: ContactFeedbackInput): Promise<FeedbackContactAttempt>;
  getFeedbackContact(input: { feedbackId: string; requestKey: string }): Promise<FeedbackContactReceipt>;
  listFeedbackContacts(input: { feedbackId: string; page: number; pageSize: number }): Promise<FeedbackContactPage>;
}

/** @aiPurpose Inspect feedback, change handling and contact its original submitter. @aiUsage Every operation authorizes the current admin; writes never acquire a read-scope requirement. */
export interface FeedbackAdministration extends FeedbackContactService {
  listFeedback(input: ListFeedbackInput): Promise<FeedbackPage>;
  getFeedback(input: { feedbackId: string }): Promise<FeedbackDetail>;
  setFeedbackHandling(input: SetFeedbackHandlingInput): Promise<FeedbackDetail>;
}

/** @aiPurpose Accept immutable feedback and expose its administration capabilities. @aiUsage Compose per request; submitters come from trusted adapters and admin operations resolve their own live authorization. */
export interface FeedbackService extends FeedbackAdministration {
  submitFeedback(command: SubmitFeedbackCommand): Promise<{ success: true }>;
}

export interface FeedbackAccess {
  requireAdmin(scope: "admin:read" | "admin:write"): Promise<string>;
}

export interface FeedbackChallenge {
  isEnabled(): Promise<boolean>;
  validate(token: string): Promise<boolean>;
}

export interface FeedbackRateLimiter {
  charge(input: { bucket: "submit-ip" | "submit-user" | "contact-admin"; key: string }): Promise<void>;
}

/** @aiPurpose Supply every feedback effect explicitly. @aiUsage Stores and access are request-scoped; native channels preserve original request evidence and the clock supplies trusted server time. */
export interface FeedbackServiceDependencies {
  repo: FeedbackRepo;
  access: FeedbackAccess;
  challenge: FeedbackChallenge;
  rateLimiter: FeedbackRateLimiter;
  emails: Pick<EmailSender, "sendEmail" | "findEmailRequest">;
  notifications: NotificationPublisher;
  now: () => Date;
}
