import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import type { FeedbackContactAttempt, FeedbackContactReceipt } from "@xsaas/saas-server/modules/feedback/index.ts";
import { contactFeedbackSchema, getFeedbackContactSchema } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";

// Browser receipt projections retain Dates; the separate admin HTTP contracts serialize them to ISO.
export const feedbackAdminBrowserContract = {
  contactFeedback: browserOperation({ operationId: "contactFeedback", serverAction: "feedback-admin", auth: "admin", input: contactFeedbackSchema, output: type<FeedbackContactAttempt>() }),
  getFeedbackContact: browserOperation({ operationId: "getFeedbackContact", serverAction: "feedback-admin", auth: "admin", input: getFeedbackContactSchema, output: type<FeedbackContactReceipt>() }),
};
