/** @aiPurpose Bind the selected native identity, analytics and capability services to framework requests. */
import "server-only";

import type { PublicOperationPolicy } from "@xsaas/saas-server/contracts/public-operation.ts";
import { createApplicationAnalytics } from "@xsaas/saas-server/composition/analytics/index.ts";
import { requireApplicationLiveBrowserAdmin } from "@xsaas/saas-server/composition/identity/index.ts";
import { applyAuthResponseCookies, getAuthRequestHeaders } from "@xsaas/saas-server/composition/identity/auth-actions.ts";
import { assertCmsEnabled } from "@xsaas/saas-server/modules/cms/cms-capability.ts";
import { createOperationContext, type OperationContext, type OperationPolicy } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { getIP } from "@xsaas/saas-server/runtime/utils/http/get-IP.ts";
import { getLocale } from "@xsaas/saas-vinext/i18n/server.ts";
import { getCurrentSession, requireCookieSession, requireVerifiedEmail } from "@xsaas/saas-vinext/utils/auth.ts";

/** @aiPurpose Supply trusted browser facts for native Actions and server-rendered reads. @aiUsage Select explicitly from the application's Action context; authorize before acquiring business providers. */
export async function createBrowserOperationContext(policy: OperationPolicy): Promise<OperationContext> {
  let analytics: ReturnType<typeof createApplicationAnalytics> | undefined;
  return createOperationContext({
    policy,
    assertCapability: () => assertCmsEnabled(),
    clientIp: await getIP(),
    authorizeSession: authorizeBrowserSession,
    authorizeAdmin: async () => ({ userId: await requireApplicationLiveBrowserAdmin() }),
    getOptionalUserId: async () => {
      const session = await getCurrentSession();
      return session?.kind === "cookie" ? session.userId : undefined;
    },
    getLocale,
    getAnalyticsAttribution: async (input) => {
      analytics ??= createApplicationAnalytics();
      return analytics.request.readAccountWorkspaceAttribution(input);
    },
    getRequestHeaders: getAuthRequestHeaders,
    applyResponseHeaders: applyAuthResponseCookies,
    getCookieSession: async () => {
      const session = await getCurrentSession();
      return session?.kind === "cookie" ? session : null;
    },
  });
}

async function authorizeBrowserSession(requirement: NonNullable<PublicOperationPolicy["sessionAuth"]>): Promise<{ userId: string }> {
  const session = await requireCookieSession();
  return requirement === "verified" ? requireVerifiedEmail() : session;
}
