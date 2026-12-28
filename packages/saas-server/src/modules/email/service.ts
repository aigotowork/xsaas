/** @aiPurpose Assemble email capabilities over explicit invocation-scoped infrastructure. */
import "server-only";
import type { EmailDependencies } from "./ports";
import type { EmailService } from "./contracts";
import { createOutboundService } from "./outbound/service";
import { createTransactionalEmails } from "./outbound/transactional";
import { createEmailActivity } from "./outbound/activity";
import { createEmailDispatcher } from "./outbound/send";
import { createLegacyEmailAdmission } from "./outbound/legacy";
import { createEmailReceiver } from "./inbound/ingest";
import { createEmailReader } from "./reading/service";
import { createEmailEvents } from "./outbound/events";
import { createEmailMaintenance } from "./maintenance";
import { createEmailDiagnostics } from "./reading/diagnostics";

export function createEmailService(dependencies: EmailDependencies): EmailService {
  const outbound = createOutboundService(dependencies);
  const sender = { sendEmail: outbound.sendEmail, replyToEmail: outbound.replyToEmail, findEmailRequest: outbound.findEmailRequest };
  const transactional = { submitTransactionalEmail: outbound.submitTransactionalEmail, ...createTransactionalEmails(outbound) };
  const reader = { ...createEmailReader(dependencies), ...createEmailActivity(dependencies), ...createEmailDiagnostics(dependencies) };
  const events = createEmailEvents(dependencies);
  const maintenance = createEmailMaintenance(dependencies);
  return {
    sender,
    transactional,
    reader,
    receiver: createEmailReceiver(dependencies),
    events: { recordEmailDeliveryEvent: events.recordEmailDeliveryEvent, handleEmailSendingEvent: events.handleEmailSendingEvent },
    maintenance: { recoverEmailWork: maintenance.recoverEmailWork, runEmailRetention: maintenance.runEmailRetention },
    worker: {
      async parseInboundEmail(input) {
        const { createEmailParser } = await import("./inbound/parse");
        return createEmailParser(dependencies).parseInboundEmail(input);
      },
      ...createEmailDispatcher(dependencies),
      ...createLegacyEmailAdmission({ identities: dependencies.identities, sender, transactional }),
    },
    admin: { ...sender, ...reader, retryEmailWork: maintenance.retryEmailWork, deleteEmailContent: maintenance.deleteEmailContent },
  };
}
