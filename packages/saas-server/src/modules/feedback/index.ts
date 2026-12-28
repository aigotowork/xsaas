/** @aiPurpose Expose feedback capabilities, dependencies and pure values. */
export { createFeedbackService } from "./factory";
export type { FeedbackContactService, FeedbackAdministration, FeedbackService, FeedbackAccess, FeedbackChallenge, FeedbackRateLimiter, FeedbackServiceDependencies } from "./contracts";
export type { FeedbackSubmitter, SubmitFeedbackCommand, FeedbackSummary, FeedbackDetail, FeedbackPage, ListFeedbackInput, SetFeedbackHandlingInput, FeedbackContactChannel, FeedbackContactState, FeedbackContactTarget, FeedbackRecord, FeedbackContactRecord } from "./model/index";
export type { FeedbackContactReceipt, FeedbackContactPage, FeedbackContactAttempt } from "./contracts";
