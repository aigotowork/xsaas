import "server-only";

import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { browserHttpRoutes, publicHttpRoutes } from "@xsaas/app/generated/http/ingress.ts";

import { problemJsonErrorHandler, problemJsonNotFoundHandler } from "@xsaas/saas-server/runtime/http/middleware/problem-json.ts";
import { lazyValue } from "@xsaas/saas-server/runtime/utils/lazy-value.ts";
import type { ApiApp, ApiEnv, ApiGatewayOptions } from "@xsaas/saas-server/runtime/http/types.ts";
import { ADMIN_API_BASE_PATH, API_BASE_PATH, API_V1_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { invocationDiagnostics } from "./middleware/invocation";
import { identifyInvocation, markInvocationPhase } from "@xsaas/saas-cloudflare/observability/invocation.ts";

/** Own every /api path. Authentication is selected by the mounted operation. */
export function createApiGateway(options: ApiGatewayOptions): ApiApp {
  const app = new Hono<ApiEnv>();
  const loadBrowserApi = lazyValue(options.loadBrowserApi);
  const loadBrowserRpcApi = lazyValue(options.loadBrowserRpcApi);

  app.onError(problemJsonErrorHandler);
  app.notFound(problemJsonNotFoundHandler);
  app.use("*", invocationDiagnostics);

  app.use(`${API_V1_BASE_PATH}/*`, cors());

  const publishBearerDelegate = async (c: Context<ApiEnv>, next: () => Promise<void>) => {
    c.set("authenticateBearer", () => options.authenticateBearer({ request: c.req.raw, env: c.env, ctx: c.executionCtx }));
    await next();
  };
  app.use(`${API_V1_BASE_PATH}/*`, publishBearerDelegate);
  for (const { method, path } of publicHttpRoutes) {
    app.on(method, path, publishBearerDelegate);
  }
  // Provider dispatch fetches this same API in a fresh Context without the gateway delegate.
  app.route("/", options.publicApi);
  for (const { method, path, transport, operationId, domain } of browserHttpRoutes) {
    const load = transport === "rpc" ? loadBrowserRpcApi : loadBrowserApi;
    app.on(method, path, async (c) => {
      identifyInvocation({ operationId, domain });
      markInvocationPhase("module");
      const api = await load();
      markInvocationPhase("dispatch");
      return api.fetch(c.req.raw, c.env, c.executionCtx);
    });
  }
  app.all(`${ADMIN_API_BASE_PATH}/*`, (c) => options.authenticateBearer({ request: c.req.raw, env: c.env, ctx: c.executionCtx }));

  app.post(`${API_BASE_PATH}/auth/stripe/webhook`, (c) => options.postStripeWebhook(c.req.raw));
  app.all(`${API_BASE_PATH}/auth/*`, async (c) => {
    const response = await options.handleAuthentication(c.req.raw);
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
  app.get(`${API_BASE_PATH}/cms-images/*`, (c) => options.getCmsImage({
    request: c.req.raw,
    path: decodeURIComponent(c.req.path.slice(`${API_BASE_PATH}/cms-images/`.length)),
  }));
  app.post(`${API_BASE_PATH}/stripe/webhook`, (c) => options.postStripeWebhook(c.req.raw));

  return app;
}
