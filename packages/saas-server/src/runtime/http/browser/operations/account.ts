import "server-only";
import { implement } from "@orpc/server";
import { accountContract } from "@xsaas/saas-server/contracts/browser/account.ts";
import type { SessionWithMeta } from "@xsaas/saas-server/contracts/types.ts";
import type { AccountSessions, SelfSessionView } from "@xsaas/saas-server/modules/account/index.ts";
import type { ApiKeyFeatureAvailability, ApiKeyService } from "@xsaas/saas-server/modules/api-keys/index.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { OAuthService } from "@xsaas/saas-server/modules/oauth/index.ts";

const implementation = implement(accountContract).$context<AccountContext>().use(operationMiddleware);

export const accountRouter = implementation.router({
  getMySessions: implementation.getMySessions.handler(async ({ context }) => {
    const sessions = await context.account.sessions.getUserSessions();
    return sessions.map(toSelfSessionView);
  }),
  getApiKeys: implementation.getApiKeys.handler(async ({ context }) => {
    const apiKeys = await context.apiKeys.listUserApiKeys();
    return { apiKeys, featureState: context.apiKeyFeatureState };
  }),
  getConnectedApps: implementation.getConnectedApps.handler(({ context }) => context.oauth.listConnectedApps()),
  revokeConnectedApp: implementation.revokeConnectedApp.handler(async ({ input, context }) => {
    await context.oauth.revokeConnectedApp({ grantId: input.grantId });

    return { grantId: input.grantId };
  }),
});

// Explicit projection also excludes future native principal or credential fields from this private view.
function toSelfSessionView(session: SessionWithMeta): SelfSessionView {
  const parsed = session.parsedUserAgent;
  return {
    id: session.id,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
    isCurrentSession: session.isCurrentSession,
    authenticationType: session.authenticationType,
    country: session.country,
    city: session.city,
    parsedUserAgent: parsed && {
      browser: { name: parsed.browser.name, version: parsed.browser.version, major: parsed.browser.major },
      device: { type: parsed.device.type, vendor: parsed.device.vendor, model: parsed.device.model },
      os: { name: parsed.os.name, version: parsed.os.version },
    },
  };
}

interface AccountContext {
  operation: OperationContext;
  account: { sessions: Pick<AccountSessions, "getUserSessions"> };
  apiKeys: Pick<ApiKeyService, "listUserApiKeys">;
  apiKeyFeatureState: ApiKeyFeatureAvailability;
  oauth: Pick<OAuthService, "listConnectedApps" | "revokeConnectedApp">;
}
