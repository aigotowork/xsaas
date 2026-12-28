/** @aiPurpose Adapt validated public feedback JSON and header retry keys to the existing submission service. */
import "server-only";

import { implement } from "@orpc/server";

import { feedbackContract } from "@xsaas/saas-server/contracts/public/feedback.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { FeedbackService } from "@xsaas/saas-server/modules/feedback/index.ts";

const implementation = implement(feedbackContract).$context<{ operation: OperationContext; feedback: Pick<FeedbackService, "submitFeedback"> }>().use(operationMiddleware);

/** @aiPurpose Bind anonymous or same-origin cookie feedback. @aiUsage The shared HTTP guard enforces the declared origin, authorization, media and body limits before input decoding. */
export const feedbackRouter = implementation.router({
  submitPublicFeedback: implementation.submitPublicFeedback.handler(async ({ input, context }) => {
    const { getClientIp, getOptionalUserId, getRequestHeaders } = context.operation;
    if (!getClientIp || !getOptionalUserId || !getRequestHeaders) {
      throw new ActionError("SERVICE_UNAVAILABLE", { key: "Client.Feedback.errorUnavailable" });
    }

    const locale = input.body.locale ?? await context.operation.getLocale();
    const headers = await getRequestHeaders();
    let userId: string | null = null;
    try {
      if (headers.has("cookie")) {
        userId = await getOptionalUserId() ?? null;
      }
    } catch {
      throw new ActionError("SERVICE_UNAVAILABLE", { key: "Client.Feedback.errorUnavailable" });
    }

    return context.feedback.submitFeedback({
      submission: { ...input.body, locale, submissionKey: input.headers["idempotency-key"] },
      submitter: { userId, source: "public_api" },
      clientIp: await getClientIp(),
    });
  }),
});
