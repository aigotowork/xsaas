/** @aiPurpose Select immutable replay, handling and original contact targets without I/O. */
import type { FeedbackDetail, SetFeedbackHandlingInput, SubmitFeedbackCommand } from "./model/index";

export function selectFeedbackContactTarget({ feedback, channel, relatedUserExists }: {
  feedback: { contactEmail: string | null; userId: string | null };
  channel: "email" | "notification";
  relatedUserExists: boolean;
}): { channel: "email"; address: string } | { channel: "notification"; userId: string }
  | { reason: "feedback_email_missing" | "feedback_user_missing" } {
  if (channel === "email") {
    return feedback.contactEmail ? { channel, address: feedback.contactEmail } : { reason: "feedback_email_missing" };
  }
  return feedback.userId && relatedUserExists
    ? { channel, userId: feedback.userId } : { reason: "feedback_user_missing" };
}

export function isSameFeedbackSubmission({
  existing,
  command,
}: {
  existing: Pick<FeedbackDetail, "message" | "contactEmail" | "sourcePath" | "locale" | "userId">;
  command: SubmitFeedbackCommand;
}): boolean {
  const { submission, submitter } = command;
  return existing.message === submission.message
    && existing.contactEmail === submission.contactEmail
    && existing.sourcePath === submission.sourcePath
    && existing.locale === submission.locale
    && existing.userId === submitter.userId;
}

export function selectFeedbackHandling({
  current,
  command,
}: {
  current: Pick<FeedbackDetail, "state" | "revision">;
  command: Pick<SetFeedbackHandlingInput, "state" | "expectedRevision">;
}): "unchanged" | "update" | "conflict" {
  if (current.state === command.state) {
    return "unchanged";
  }
  return current.revision === command.expectedRevision ? "update" : "conflict";
}
