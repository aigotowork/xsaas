/** @aiPurpose Declare feedback key arbitration and conditional persistence exactly once. */
import type { SubmitFeedbackInput } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import type { FeedbackRecord, FeedbackContactRecord, FeedbackSubmitter, ListFeedbackInput, FeedbackContactTarget, FeedbackContactState } from "@xsaas/saas-server/modules/feedback/model/index.ts";

/** @aiPurpose Keep feedback persistence decisions atomic. @aiUsage Unique submission/contact keys arbitrate races; handling and target updates are compare-and-set operations, never read-then-unconditional writes. */
export interface FeedbackRepo {
  findSubmissionByKey(input: { submissionKey: string }): Promise<FeedbackRecord | undefined>;
  findSubmission(input: { feedbackId: string }): Promise<FeedbackRecord | undefined>;
  insertSubmission(input: { submission: Omit<SubmitFeedbackInput, "captchaToken">; submitter: FeedbackSubmitter; now: Date }): Promise<boolean>;
  userExists(input: { userId: string | null }): Promise<boolean>;
  listSubmissions(input: ListFeedbackInput): Promise<{ entries: FeedbackRecord[]; totalCount: number }>;
  setHandling(input: { feedbackId: string; revision: number; previousState: FeedbackRecord["state"]; state: FeedbackRecord["state"]; actorUserId: string; now: Date }): Promise<boolean>;
  findContactByKey(input: { requestKey: string }): Promise<FeedbackContactRecord | undefined>;
  insertContact(input: { requestKey: string; feedbackId: string; actorUserId: string; target: FeedbackContactTarget; now: Date }): Promise<void>;
  listContacts(input: { feedbackId: string; page: number; pageSize: number }): Promise<{ entries: FeedbackContactRecord[]; totalCount: number }>;
  linkContactTarget(input: { contactId: string; targetId: string; now: Date }): Promise<FeedbackContactRecord | undefined>;
  recordContactFailure(input: { contactId: string; state: Exclude<FeedbackContactState, "accepted">; code: string; now: Date }): Promise<void>;
}

