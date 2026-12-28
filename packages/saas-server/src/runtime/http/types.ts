import type { Context, Hono } from "hono";

import type { HttpOperationDependencies } from "@xsaas/saas-server/runtime/http/runtime/operation-context.ts";
import type { AdminIdentity } from "@xsaas/saas-server/modules/administration/admin-principal/contracts.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { RateLimitSnapshot } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";

// One Hono environment for the whole API: `Bindings` is the Worker env (D1/KV/queues),
// and the authenticated principal is published as a context variable by the auth middleware.
export interface ApiEnv {
  Bindings: Env;
  Variables: {
    authenticateBearer?: () => Promise<Response>;
    principal: ApiPrincipal;
    createAdminIdentity: () => AdminIdentity;
    createAnalyticsAttribution: HttpOperationDependencies["createAnalyticsAttribution"];
    /** The bucket this request was charged against, republished as `RateLimit-*` on the response. */
    rateLimitQuota?: RateLimitSnapshot;
    operationContext: OperationContext;
    responseCacheControl?: string;
  };
}

export type ApiApp = Hono<ApiEnv>;

export interface ApiGatewayOptions {
  publicApi: ApiApp;
  loadBrowserApi(): Promise<ApiApp>;
  loadBrowserRpcApi(): Promise<ApiApp>;
  authenticateBearer: (args: { request: Request; env: Env; ctx: Context<ApiEnv>["executionCtx"] }) => Promise<Response>;
  handleAuthentication(request: Request): Promise<Response>;
  getCmsImage(input: { request: Request; path: string }): Promise<Response>;
  postStripeWebhook(request: Request): Promise<Response>;
}
