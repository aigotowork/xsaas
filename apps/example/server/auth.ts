/** @aiPurpose Install actual password/session identity without optional registration, email or commerce producers. */
import "server-only";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { getTrustedAuthOrigins } from "@xsaas/app/config/auth-origins.ts";
import { createAuthServer } from "@xsaas/saas-server/composition/identity/auth-server.ts";
import type { ApplicationIdentity } from "@xsaas/saas-server/composition/identity/application.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { hashPassword, verifyPassword } from "@xsaas/saas-server/runtime/utils/password-hasher.ts";
import { consumeRateLimit } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { resetRateLimit } from "@xsaas/saas-cloudflare/runtime/rate-limit.ts";

export const applicationIdentity: ApplicationIdentity = {
  createAuth({ db, stripeWebhookPlugin }) {
    if (stripeWebhookPlugin) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Errors.notAuthorized" });
    }
    return createAuthServer({
      mode: "password-session", db, stripeWebhookPlugin: null, config: getServerConfig(), trustedOrigins: getTrustedAuthOrigins(),
      passwords: { hashPassword, verifyPassword }, throttles: { consume: consumeRateLimit, reset: resetRateLimit },
      now: () => new Date(), newRequestKey: () => crypto.randomUUID(),
    });
  },
};
