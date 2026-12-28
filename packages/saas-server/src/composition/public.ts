/** @aiPurpose Compose the public API and lazy MCP transport around request-scoped domain providers. */
import "server-only";

import { createApiApp } from "@xsaas/saas-server/runtime/http/index.ts";
import { createApiAuth } from "@xsaas/saas-server/runtime/http/middleware/auth.ts";
import type { ApiApp } from "@xsaas/saas-server/runtime/http/types.ts";
import type { createMcpApiHandler } from "@xsaas/saas-server/runtime/mcp/index.ts";
import { getApiKeyPrincipal, revalidateApiKeyPrincipal } from "@xsaas/saas-server/composition/identity/api-key-principal.ts";
import { lazyValue } from "@xsaas/saas-server/runtime/utils/lazy-value.ts";
import { createApplicationSessionIdentityReader } from "./identity/session";

import { createApplicationBearerPrincipalResolver } from "./identity/oauth-bearer";
import { publicContextProviders } from "@xsaas/app/generated/composition/generated-public-context.ts";
import { createApplicationHttpOperationDependencies } from "./http-operation";

/** @aiPurpose Initialize one public transport graph with no captured database or principal. @aiUsage The Worker retains this graph per isolate; domain providers run only after each request guard. */
export function createPublicApplication(): PublicApplication {
  const resolveBearerPrincipal = createApplicationBearerPrincipalResolver();
  const api = createApiApp({
    authenticate: createApiAuth({
      resolveBearerPrincipal,
      getApiKeyPrincipal: (secret) => getApiKeyPrincipal({ secret, identity: createApplicationSessionIdentityReader() }),
      revalidateApiKeyPrincipal: (principal) => revalidateApiKeyPrincipal({ principal, identity: createApplicationSessionIdentityReader() }),
    }),
    providers: publicContextProviders,
    ...createApplicationHttpOperationDependencies(),
  });
  const loadMcp = lazyValue(async () =>
    (await import("@xsaas/saas-server/runtime/mcp/index.ts")).createMcpApiHandler({ app: api, resolveBearerPrincipal }));
  return { api, mcp: {
    async fetch(request, env, ctx) {
      return (await loadMcp()).fetch(request, env, ctx);
    },
  } };
}
export interface PublicApplication {
  api: ApiApp;
  mcp: ReturnType<typeof createMcpApiHandler>;
}
