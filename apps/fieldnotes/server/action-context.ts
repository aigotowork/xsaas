import "server-only";

import { getLocale } from "@xsaas/saas-vinext/i18n/server.ts";
import { applyFrameworkResponseHeaders, readFrameworkRequestHeaders } from "@xsaas/saas-vinext/utils/request-transport.ts";
import { createOperationContext, type OperationContext, type OperationPolicy } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { getIP } from "@xsaas/saas-server/runtime/utils/http/get-IP.ts";
import { getCurrentSession, requireCookieSession, requireVerifiedEmail } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { requireApplicationLiveBrowserAdmin } from "@xsaas/saas-server/composition/identity/admin-identity.ts";

/**
 * @aiPurpose Bind selected Fieldnotes Actions to native live identity and trusted framework facts.
 * @aiUsage Generated Actions run inside the shared framework invocation; optional capabilities remain absent.
 */
export async function createActionOperationContext(policy: OperationPolicy): Promise<OperationContext> {
  const requestHeaders = await readFrameworkRequestHeaders();
  return createOperationContext({
    policy,
    clientIp: await getIP(requestHeaders),
    authorizeSession: async (requirement) => {
      const session = await requireCookieSession();
      return requirement === "verified" ? requireVerifiedEmail() : session;
    },
    authorizeAdmin: async () => ({ userId: await requireApplicationLiveBrowserAdmin() }),
    getOptionalUserId: async () => (await readCookieSession())?.userId,
    getCookieSession: readCookieSession,
    getLocale,
    getRequestHeaders: readFrameworkRequestHeaders,
    applyResponseHeaders: applyFrameworkResponseHeaders,
  });
}

async function readCookieSession() {
  const session = await getCurrentSession();
  return session?.kind === "cookie" ? session : null;
}
