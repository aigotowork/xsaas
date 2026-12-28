/** @aiPurpose Mounts private mail administration on existing admin scopes and native domain services. */
import "server-only";
import { implement } from "@orpc/server";
import { adminMailContract } from "@xsaas/saas-server/contracts/admin/mail.ts";
import { getOperationActorId, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { EmailAdministration } from "@xsaas/saas-server/modules/email/index.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import * as s from "@xsaas/saas-server/modules/api/schemas/email.schema.ts";
const adminMailImplementation = implement(adminMailContract).$context<{ mail: EmailAdministration; operation: OperationContext }>();
export const adminMailRouter = adminMailImplementation.router({
  adminListMail: adminMailImplementation.adminListMail.handler(async ({ input: request, context }) => {
    const response: z.output<typeof s.emailInboxPageSchema> = await context.mail.listEmailConversations(request.query);
    return response;
  }),
  adminListMailActivity: adminMailImplementation.adminListMailActivity.handler(async ({ input: request, context }) => {
    const response: z.output<typeof s.emailActivityPageSchema> = await context.mail.listEmailActivity(request.query);
    return response;
  }),
  adminGetMailDiagnostics: adminMailImplementation.adminGetMailDiagnostics.handler(async ({ context }) => {
    const response: z.output<typeof s.emailDiagnosticSchema> = await context.mail.getEmailDiagnostics();
    return response;
  }),
  adminFindMailRequest: adminMailImplementation.adminFindMailRequest.handler(async ({ input: request, context }) => {
    const response: z.output<typeof s.emailLookupSchema> = await context.mail.findEmailRequest({ ...request.query, source: await adminSource(context.operation) });
    return response;
  }),
  adminSendMail: adminMailImplementation.adminSendMail.handler(async ({ input: request, context }) => {
    const response: z.output<typeof s.emailAdmissionSchema> = await context.mail.sendEmail({ ...request.body, source: await adminSource(context.operation) });
    return response;
  }),
  adminReplyToMail: adminMailImplementation.adminReplyToMail.handler(async ({ input: request, context }) => {
    const response: z.output<typeof s.emailAdmissionSchema> = await context.mail.replyToEmail({ ...request.body, source: await adminSource(context.operation) });
    return response;
  }),
  adminGetMailConversation: adminMailImplementation.adminGetMailConversation.handler(async ({ input: request, context }) => {
    const response: z.output<typeof s.emailConversationPageSchema> = await context.mail.getEmailConversation({ ...request.params, ...request.query });
    return response;
  }),
  adminGetMailMessage: adminMailImplementation.adminGetMailMessage.handler(async ({ input: request, context }) => {
    const response: z.output<typeof s.emailMessageViewSchema> = await context.mail.getEmailMessage(request.params);
    return response;
  }),
  adminGetMailReceipt: adminMailImplementation.adminGetMailReceipt.handler(async ({ input: request, context }) => {
    const response: z.output<typeof s.emailReceiptSchema> = await context.mail.getEmailReceipt(request.params);
    return response;
  }),
  adminGetMailAttempts: adminMailImplementation.adminGetMailAttempts.handler(async ({ input: request, context }) => {
    const response: z.output<typeof s.emailAttemptsSchema> = await context.mail.getEmailAttempts(request.params);
    return response;
  }),
  adminRetryMailWork: adminMailImplementation.adminRetryMailWork.handler(async ({ input: request, context }) => {
    const response: z.output<typeof s.emailRetryResultSchema> = await context.mail.retryEmailWork({ ...request.params, ...request.body });
    return response;
  }),
  adminDeleteMailContent: adminMailImplementation.adminDeleteMailContent.handler(async ({ input: request, context }) => {
    const response: z.output<typeof s.emailDeleteResultSchema> = await context.mail.deleteEmailContent(request.params);
    return response;
  }),
});
async function adminSource(operation: OperationContext) {
  return { kind: "admin", id: await getOperationActorId({ operation }) };
}
