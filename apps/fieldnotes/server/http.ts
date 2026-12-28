import "server-only";

import { Hono } from "hono";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { createBrowserHttpOperation } from "@xsaas/saas-server/runtime/http/runtime/browser-operation.ts";
import { problemJsonErrorHandler, problemJsonNotFoundHandler } from "@xsaas/saas-server/runtime/http/middleware/problem-json.ts";
import { createBrowserRpcContractRoutes } from "@xsaas/app/generated/http/browser-rpc-routes.ts";
import { createBrowserContractRoutes } from "@xsaas/app/generated/http/browser-routes.ts";
import { browserHttpContextProviders } from "@xsaas/app/generated/composition/generated-browser-context.ts";
import { browserRpcContextProviders } from "@xsaas/app/generated/composition/generated-browser-rpc-context.ts";
import { readCookieSessionFromHeaders } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { createApplicationAdminIdentity } from "@xsaas/saas-server/composition/identity/admin-identity.ts";

export function createFieldnotesHttpApplication() {
  const guard = createBrowserHttpOperation({
    readCookieSession: readCookieSessionFromHeaders,
    isLiveAdmin: (input) => createApplicationAdminIdentity().isLiveAdmin(input),
  });
  const app = new Hono<ApiEnv>().onError(problemJsonErrorHandler).notFound(problemJsonNotFoundHandler);
  app.route("/", createBrowserContractRoutes({ guard, providers: browserHttpContextProviders }));
  app.route("/", createBrowserRpcContractRoutes({ guard, providers: browserRpcContextProviders }));
  return app;
}
