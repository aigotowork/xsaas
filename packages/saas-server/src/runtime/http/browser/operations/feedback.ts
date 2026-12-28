import "server-only";
import { implement } from "@orpc/server";
import { feedbackBrowserContract } from "@xsaas/saas-server/contracts/browser/feedback.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { FeedbackService } from "@xsaas/saas-server/modules/feedback/index.ts";

const implementation = implement(feedbackBrowserContract).$context<FeedbackContext>().use(operationMiddleware);

export const feedbackBrowserRouter = implementation.router({
  submitFeedback: implementation.submitFeedback.handler(async ({ input: submission, context }) => {
    let userId: string | null;
    try {
      userId = (await context.operation.getCookieSession?.())?.userId ?? null;
    } catch {
      throw new ActionError("SERVICE_UNAVAILABLE", { key: "Client.Feedback.errorUnavailable" });
    }
    return context.feedback.submitFeedback({ submission, submitter: { userId, source: "web_form" }, clientIp: await context.operation.getClientIp?.() ?? null });
  }),
});

interface FeedbackContext {
  operation: OperationContext;
  feedback: FeedbackService;
}
