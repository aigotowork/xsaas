/** @aiPurpose Bind native password registration and verified sessions to the selected Fieldnotes store. */
import "server-only";

import { getServerConfig } from "@xsaas/app/config/server.ts";
import { getTrustedAuthOrigins } from "@xsaas/app/config/auth-origins.ts";
import { createAuthServer } from "@xsaas/saas-server/composition/identity/auth-server.ts";
import type { ApplicationIdentity } from "@xsaas/saas-server/composition/identity/application.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { hashPassword, verifyPassword } from "@xsaas/saas-server/runtime/utils/password-hasher.ts";
import { consumeRateLimit } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { resetRateLimit } from "@xsaas/saas-cloudflare/runtime/rate-limit.ts";
import { validateTurnstileToken } from "@xsaas/saas-cloudflare/runtime/validate-captcha.ts";
import { createRegistrationPolicy } from "@xsaas/saas-server/modules/identity/auth/blocked-email-guard.ts";
import { createRegistrationRepo } from "@xsaas/saas-server/modules/identity/repository/registration/index.ts";

export const applicationIdentity: ApplicationIdentity = {
  createAuth({ db, stripeWebhookPlugin }) {
    if (stripeWebhookPlugin) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Errors.notAuthorized" });
    }
    return createAuthServer({
      mode: "full", db, stripeWebhookPlugin: null, config: getServerConfig(), trustedOrigins: getTrustedAuthOrigins(),
      passwords: { hashPassword, verifyPassword }, throttles: { consume: consumeRateLimit, reset: resetRateLimit },
      validateCaptcha: validateTurnstileToken,
      registrationPolicy: createRegistrationPolicy({ repo: createRegistrationRepo({ db }) }),
      providers: () => Promise.resolve([]),
      email: {
        async sendPasswordResetEmail(input) {
          return (await import("./email.ts")).createFieldnotesEmail().sendPasswordResetEmail(input);
        },
        async sendVerificationEmail(input) {
          return (await import("./email.ts")).createFieldnotesEmail().sendVerificationEmail(input);
        },
      },
      now: () => new Date(), newRequestKey: () => crypto.randomUUID(),
    });
  },
};
