import "server-only";
import { implement } from "@orpc/server";
import { mailComposeContract } from "@xsaas/saas-server/contracts/browser/mail-compose.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { requireOperationCookieSession, operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { EmailAdministration } from "@xsaas/saas-server/modules/email/index.ts";

const implementation = implement(mailComposeContract).$context<MailComposeContext>().use(operationMiddleware);

export const mailComposeRouter = implementation.router({
  sendEmail: implementation.sendEmail.handler(async ({ input, context }) => {
    const actor = await requireOperationCookieSession({ operation: context.operation });
    const command = { source: { kind: "admin", id: actor.userId }, requestKey: input.requestKey, requestedAt: input.requestedAt };
    if (input.inboundMessageId) {
      return context.mail.replyToEmail({ ...command, inboundMessageId: input.inboundMessageId, text: input.content.text });
    }
    if (!input.recipient) {
      throw new ActionError("EMAIL_INPUT_INVALID", { key: "Server.mailOutbound.invalid" });
    }
    return context.mail.sendEmail({ ...command, recipient: input.recipient, content: input.content });
  }),
});

interface MailComposeContext {
  operation: OperationContext;
  mail: EmailAdministration;
}
