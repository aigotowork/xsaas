/** @aiPurpose Assemble immutable feedback, administration and contacts with current-request infrastructure. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createFeedbackRepo } from "@xsaas/saas-server/modules/feedback/repository/index.ts";
import { createFeedbackAccess } from "./feedback-access";
import { createFeedbackChallenge, createFeedbackRateLimiter } from "./feedback-abuse";
import { createFeedbackService, type FeedbackService } from "@xsaas/saas-server/modules/feedback/index.ts";
import { createApplicationAdminIdentity } from "../identity/admin-identity";
import type { EmailSender } from "@xsaas/saas-server/modules/email/index.ts";
import { createApplicationNotificationService } from "./notifications";

/** @aiPurpose Bind feedback to D1, live identity, shared limits, Turnstile and native channels. @aiUsage Construct in a request; trusted submitters are supplied by entrypoints, while admin identity is resolved per operation. */
export function createApplicationFeedbackService(): FeedbackService {
  const now = () => new Date();
  let emailSender: Promise<Pick<EmailSender, "sendEmail" | "findEmailRequest">> | undefined;
  return createFeedbackService({
    repo: createFeedbackRepo({ db: getDB() }),
    access: createFeedbackAccess({ identity: createApplicationAdminIdentity() }),
    challenge: createFeedbackChallenge(),
    rateLimiter: createFeedbackRateLimiter({ now }),
    emails: {
      async sendEmail(input) {
        return (await loadEmailSender()).sendEmail(input);
      },
      async findEmailRequest(input) {
        return (await loadEmailSender()).findEmailRequest(input);
      },
    },
    notifications: createApplicationNotificationService().publisher,
    now,
  });

  function loadEmailSender(): Promise<Pick<EmailSender, "sendEmail" | "findEmailRequest">> {
    emailSender ??= import("./email").then(({ createApplicationEmailService }) => createApplicationEmailService().sender);
    return emailSender;
  }
}
