import "server-only";
import { implement } from "@orpc/server";
import { feedbackAdminBrowserContract } from "@xsaas/saas-server/contracts/browser/feedback-admin.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { FeedbackService } from "@xsaas/saas-server/modules/feedback/index.ts";

const implementation = implement(feedbackAdminBrowserContract).$context<FeedbackAdminContext>().use(operationMiddleware);

export const feedbackAdminBrowserRouter = implementation.router({
  contactFeedback: implementation.contactFeedback.handler(({ input, context }) => context.feedbackContacts.contactFeedbackSubmitter(input)),
  getFeedbackContact: implementation.getFeedbackContact.handler(({ input, context }) => context.feedbackContacts.getFeedbackContact(input)),
});

interface FeedbackAdminContext {
  operation: OperationContext;
  feedbackContacts: FeedbackService;
}
