/** @aiPurpose Explicitly install Starter's complete native identity capabilities and atomic effects. */
import "server-only";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { getConfiguredAuthProviders } from "@xsaas/app/config/auth-providers.ts";
import { getTrustedAuthOrigins } from "@xsaas/app/config/auth-origins.ts";
import { createAuthServer } from "@xsaas/saas-server/composition/identity/auth-server.ts";
import type { ApplicationIdentity } from "@xsaas/saas-server/composition/identity/application.ts";
import { createRegistrationRepo } from "@xsaas/saas-server/modules/identity/repository/registration/index.ts";
import { createAuthAnalyticsRepo } from "@xsaas/saas-server/modules/identity/repository/observability/index.ts";
import { createAuthAnalytics, createRegistrationPolicy } from "@xsaas/saas-server/modules/identity/auth/index.ts";
import { hashPassword, verifyPassword } from "@xsaas/saas-server/runtime/utils/password-hasher.ts";
import { consumeRateLimit } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { resetRateLimit } from "@xsaas/saas-cloudflare/runtime/rate-limit.ts";
import { validateTurnstileToken } from "@xsaas/saas-cloudflare/runtime/validate-captcha.ts";
import { createApplicationAnalyticsService } from "@xsaas/saas-server/composition/analytics/service.ts";
import { readAnalyticsHeaderContext } from "@xsaas/saas-server/composition/analytics/request-attribution.ts";
import { createApplicationPromotionAccountFacts, createApplicationReferralCandidates } from "@xsaas/saas-server/composition/promotion/accounts.ts";

export const applicationIdentity: ApplicationIdentity = {
  createAuth({ db, stripeWebhookPlugin }) {
    const analytics = createApplicationAnalyticsService();
    const now = () => new Date();
    return createAuthServer({
      mode: "full", trustedOrigins: getTrustedAuthOrigins(), stripeWebhookPlugin,
      db, config: getServerConfig(), providers: getConfiguredAuthProviders,
      passwords: { hashPassword, verifyPassword }, throttles: { consume: consumeRateLimit, reset: resetRateLimit },
      validateCaptcha: validateTurnstileToken,
      registrationPolicy: createRegistrationPolicy({ repo: createRegistrationRepo({ db }) }),
      promotion: createApplicationPromotionAccountFacts({ database: db.$client }),
      readReferralCandidate: ({ headers, explicitCode }) => createApplicationReferralCandidates({ headers }).read({ explicitCode }),
      analytics: createAuthAnalytics({ facts: createAuthAnalyticsRepo({ db }), accountWorkspace: analytics.accountWorkspace,
        readAttribution: async (input) => ({ sourceSurface: "web", contextId: await readAnalyticsHeaderContext({ contexts: analytics.contexts, ...input }) }), now }),
      email: {
        sendPasswordResetEmail: async (input) => (await import("@xsaas/saas-server/composition/communications/email.ts")).createApplicationEmailService().transactional.sendPasswordResetEmail(input),
        sendVerificationEmail: async (input) => (await import("@xsaas/saas-server/composition/communications/email.ts")).createApplicationEmailService().transactional.sendVerificationEmail(input),
      },
      now, newRequestKey: () => crypto.randomUUID(),
    });
  },
};
