/** @aiPurpose Compose the internal API and its lazy MCP adapter around one application instance. */
import "server-only";

import { createAdminApiApp } from "@xsaas/saas-server/runtime/http/admin/index.ts";
import { createApiAuth } from "@xsaas/saas-server/runtime/http/middleware/auth.ts";
import type { ApiApp } from "@xsaas/saas-server/runtime/http/types.ts";
import type { createAdminMcpApiHandler } from "@xsaas/saas-server/runtime/mcp/admin.ts";
import { getApiKeyPrincipal, revalidateApiKeyPrincipal } from "@xsaas/saas-server/composition/identity/api-key-principal.ts";
import { lazyValue } from "@xsaas/saas-server/runtime/utils/lazy-value.ts";
import { createApplicationSessionIdentityReader } from "./identity/session";

import { createApplicationBearerPrincipalResolver } from "./identity/oauth-bearer";
import { createApplicationAdminIdentity } from "./identity/admin-identity";
import { adminContextProviders } from "@xsaas/app/generated/composition/generated-admin-context.ts";
import { createApplicationHttpOperationDependencies } from "./http-operation";

/** @aiPurpose Assemble internal transports and concrete domain providers once. @aiUsage The Worker owns this graph for its isolate; services and identities remain request-scoped, and MCP loads only on demand. */
export function createAdminApplication(): AdminApplication {
  const resolveBearerPrincipal = createApplicationBearerPrincipalResolver();
  const api = createAdminApiApp({
    authenticate: createApiAuth({
      resolveBearerPrincipal,
      getApiKeyPrincipal: (secret) => getApiKeyPrincipal({ secret, identity: createApplicationSessionIdentityReader() }),
      revalidateApiKeyPrincipal: (principal) => revalidateApiKeyPrincipal({ principal, identity: createApplicationSessionIdentityReader() }),
    }),
    ...createApplicationHttpOperationDependencies(),
    createIdentity: createApplicationAdminIdentity,
    providers: adminContextProviders,
  });
  const loadMcp = lazyValue(async () =>
    (await import("@xsaas/saas-server/runtime/mcp/admin.ts")).createAdminMcpApiHandler({ app: api, createIdentity: createApplicationAdminIdentity, resolveBearerPrincipal }));

  return {
    api,
    mcp: {
      fetch: async (request: Request, env: Env, ctx: ExecutionContext): Promise<Response> => {
        return (await loadMcp()).fetch(request, env, ctx);
      },
    },
  };
}

/** @aiPurpose Expose the initialized internal HTTP and MCP capabilities. @aiUsage Both transports share the same API graph, with no retained request database or principal. */
export interface AdminApplication {
  api: ApiApp;
  mcp: ReturnType<typeof createAdminMcpApiHandler>;
}
