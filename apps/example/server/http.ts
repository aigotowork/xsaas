import "server-only";
import { Hono } from "hono";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { createApiOperation } from "@xsaas/saas-server/runtime/http/runtime/operation.ts";
import { createBrowserHttpOperation } from "@xsaas/saas-server/runtime/http/runtime/browser-operation.ts";
import { problemJsonErrorHandler, problemJsonNotFoundHandler } from "@xsaas/saas-server/runtime/http/middleware/problem-json.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { createPublicContractRoutes } from "@xsaas/app/generated/http/public-router.ts";
import { createBrowserRpcContractRoutes } from "@xsaas/app/generated/http/browser-rpc-routes.ts";
import { createBrowserContractRoutes } from "@xsaas/app/generated/http/browser-routes.ts";
import { browserHttpContextProviders } from "@xsaas/app/generated/composition/generated-browser-context.ts";
import { readCookieSessionFromHeaders } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { createApplicationAdminIdentity } from "@xsaas/saas-server/composition/identity/admin-identity.ts";
import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { publicContextProviders } from "@xsaas/app/generated/composition/generated-public-context.ts";
import { browserRpcContextProviders } from "@xsaas/app/generated/composition/generated-browser-rpc-context.ts";

/** Select native live identity and generated private/public projections; optional producers are absent. */
export function createExampleHttpApplication() {
  const dependencies = {
    readCookieSession: readCookieSessionFromHeaders,
    isLiveAdmin: (input: { userId: string }) => createApplicationAdminIdentity().isLiveAdmin(input),
  };
  const app = new Hono<ApiEnv>();
  app.onError(problemJsonErrorHandler);
  app.notFound(problemJsonNotFoundHandler);
  app.on(["GET", "POST"], "/api/auth/*", (context) => createApplicationAuth().handler(context.req.raw));
  const guard = createApiOperation({ ...dependencies, authenticate: async () => { throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" }); } });
  app.route("/api", createPublicContractRoutes({ guard, providers: publicContextProviders }));
  app.route("/", createBrowserContractRoutes({ guard: createBrowserHttpOperation(dependencies), providers: browserHttpContextProviders }));
  app.route("/", createBrowserRpcContractRoutes({ guard: createBrowserHttpOperation(dependencies), providers: browserRpcContextProviders }));
  return app;
}

