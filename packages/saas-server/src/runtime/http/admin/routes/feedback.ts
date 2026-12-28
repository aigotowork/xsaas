/** @aiPurpose Declare administration feedback operations and typed wire projections over native services. */
import "server-only";
import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { adminFeedbackContract } from "@xsaas/saas-server/contracts/admin/feedback.ts";
import type { FeedbackAdministration, FeedbackDetail, FeedbackSummary, FeedbackContactReceipt } from "@xsaas/saas-server/modules/feedback/index.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { adminFeedbackDetailSchema, adminFeedbackPageSchema, adminFeedbackSummarySchema, adminFeedbackContactSchema, adminFeedbackContactAttemptSchema, adminFeedbackContactsPageSchema } from "@xsaas/saas-server/modules/api/schemas/feedback.schema.ts";
const adminFeedbackImplementation = implement(adminFeedbackContract).$context<AdminFeedbackContext>().use(operationMiddleware);

/** @aiPurpose Bind feedback operations to their native contract. @aiUsage Inject feedback through oRPC context; transport mounting belongs to the API App. */
export const adminFeedbackRouter = adminFeedbackImplementation.router({
  adminListFeedback: adminFeedbackImplementation.adminListFeedback.handler(async ({ input: request, context }) => {
    const page = await context.feedback.listFeedback(request.query);
    const response: z.output<typeof adminFeedbackPageSchema> = { ...page, entries: page.entries.map(toFeedbackSummaryResponse) };
    return response;
  }),
  adminGetFeedback: adminFeedbackImplementation.adminGetFeedback.handler(async ({ input: request, context }) => {
    return toFeedbackDetailResponse(await context.feedback.getFeedback(request.params));
  }),
  adminSetFeedbackHandling: adminFeedbackImplementation.adminSetFeedbackHandling.handler(async ({ input: request, context }) => {
    return toFeedbackDetailResponse(await context.feedback.setFeedbackHandling({ ...request.params, ...request.body }));
  }),
  adminContactFeedbackSubmitter: adminFeedbackImplementation.adminContactFeedbackSubmitter.handler(async ({ input: request, context }) => {
    const result = await context.feedback.contactFeedbackSubmitter({ ...request.params, ...request.body });
    const response: z.output<typeof adminFeedbackContactAttemptSchema> = { ...toContactResponse(result), replayed: result.replayed };
    return response;
  }),
  adminListFeedbackContacts: adminFeedbackImplementation.adminListFeedbackContacts.handler(async ({ input: request, context }) => {
    const page = await context.feedback.listFeedbackContacts({ ...request.params, ...request.query });
    const response: z.output<typeof adminFeedbackContactsPageSchema> = { ...page, entries: page.entries.map(toContactResponse) };
    return response;
  }),
  adminGetFeedbackContact: adminFeedbackImplementation.adminGetFeedbackContact.handler(async ({ input: request, context }) => {
    return toContactResponse(await context.feedback.getFeedbackContact(request.params));
  })
});

function toFeedbackSummaryResponse(entry: FeedbackSummary): z.output<typeof adminFeedbackSummarySchema> {
  return { ...entry, createdAt: entry.createdAt.toISOString() };
}
function toFeedbackDetailResponse(entry: FeedbackDetail): z.output<typeof adminFeedbackDetailSchema> {
  return { ...entry, createdAt: entry.createdAt.toISOString(), handledAt: entry.handledAt?.toISOString() ?? null };
}
function toContactResponse(entry: FeedbackContactReceipt): z.output<typeof adminFeedbackContactSchema> {
  return { ...entry, createdAt: entry.createdAt.toISOString() };
}

interface AdminFeedbackContext {
  operation: OperationContext;
  feedback: FeedbackAdministration;
}
