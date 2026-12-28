/** @aiPurpose Own pure feedback values and immutable source facts shared by Service and Repo. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { ContactFeedbackInput, SubmitFeedbackInput, feedbackHandlingSchema, listFeedbackSchema } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";


export interface FeedbackSubmitter {
  userId: string | null;
  source: NonNullable<ListFeedbackInput["source"]>;
}

export interface SubmitFeedbackCommand {
  submission: SubmitFeedbackInput;
  submitter: FeedbackSubmitter;
  /** Worker-sanitized IP, never an arbitrary forwarding header. */
  clientIp: string | null;
}

export interface FeedbackSummary {
  id: string;
  source: FeedbackSubmitter["source"];
  state: SetFeedbackHandlingInput["state"];
  userId: string | null;
  hasContactEmail: boolean;
  excerpt: string;
  createdAt: Date;
}

export interface FeedbackDetail extends FeedbackSummary {
  message: string;
  contactEmail: string | null;
  sourcePath: string | null;
  locale: Locale;
  revision: number;
  handledAt: Date | null;
  handledByUserId: string | null;
  contactOptions: {
    email: { available: boolean; reason: "feedback_email_missing" | null };
    notification: { available: boolean; reason: "feedback_user_missing" | null };
  };
}

export interface FeedbackPage {
  entries: FeedbackSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export type ListFeedbackInput = z.output<typeof listFeedbackSchema>;

export type SetFeedbackHandlingInput = z.output<typeof feedbackHandlingSchema>;

export type FeedbackContactChannel = ContactFeedbackInput["command"]["channel"];
export type FeedbackContactState = "unconfirmed" | "accepted" | "rejected";
export type FeedbackContactTarget =
  | { channel: "email"; address: string }
  | { channel: "notification"; userId: string };

export interface FeedbackRecord extends Omit<SubmitFeedbackInput, "captchaToken"> {
  id: string;
  userId: string | null;
  source: FeedbackSubmitter["source"];
  state: SetFeedbackHandlingInput["state"];
  revision: number;
  createdAt: Date;
  updatedAt: Date;
  handledAt: Date | null;
  handledByUserId: string | null;
}

export interface FeedbackContactRecord {
  id: string;
  requestKey: string;
  feedbackId: string;
  actorUserId: string;
  channel: FeedbackContactChannel;
  recipientEmail: string | null;
  recipientUserId: string | null;
  acceptanceState: FeedbackContactState;
  targetId: string | null;
  lastErrorCode: string | null;
  createdAt: Date;
  updatedAt: Date;
}

