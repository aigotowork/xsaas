import "server-only";
import type { OAuthProvider } from "@xsaas/saas-server/modules/oauth/ports.ts";

import { getOAuthApi, type OAuthHelpers, type OAuthProviderOptions } from "@cloudflare/workers-oauth-provider";

// The library also assigns `env.OAUTH_PROVIDER` on the env object it hands to the wrapped
// handlers, but Next server code reads env through `cloudflare:workers` — a different reference.
// Building the helpers ourselves works identically in pages, actions, the queue, and the cron.
// The library validates a full routing configuration even for helpers that never route a request,
// so the handlers here exist only to satisfy that constructor check.
const NOOP_HANDLER = { fetch: () => new Response(null, { status: 404 }) };

export function createOAuthProviderHelpers({ bindings, options }: { bindings: Env; options: Omit<OAuthProviderOptions<Env>, "defaultHandler"> }): OAuthHelpers {
  return getOAuthApi<Env>(
    {
      ...options,
      defaultHandler: NOOP_HANDLER,
      apiRoute: [],
      apiHandler: NOOP_HANDLER,
    },
    bindings,
  );
}

export function createCloudflareOAuthProvider({ helpers }: { helpers: OAuthHelpers }): OAuthProvider {
  return {
    parseAuthRequest: (request) => helpers.parseAuthRequest(request),
    lookupClient: async (clientId) => {
      const client = await helpers.lookupClient(clientId);
      return client ? {
        clientId: client.clientId,
        clientName: client.clientName,
        logoUri: client.logoUri,
        redirectUris: client.redirectUris,
        tokenEndpointAuthMethod: client.tokenEndpointAuthMethod,
      } : null;
    },
    listUserGrants: ({ userId, ...page }) => helpers.listUserGrants(userId, page),
    revokeGrant: ({ grantId, userId }) => helpers.revokeGrant(grantId, userId),
    completeAuthorization: (input) => helpers.completeAuthorization(input),
    renewClient: async (clientId) => Boolean(await helpers.updateClient(clientId, {})),
    deleteClient: (clientId) => helpers.deleteClient(clientId),
    purgeExpiredData: (input) => helpers.purgeExpiredData(input),
  };
}
