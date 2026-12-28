import "server-only";

import type { MiddlewareHandler } from "hono";
import { createHttpOperationContext, runWithHttpOperation, type HttpOperationDependencies } from "@xsaas/saas-server/runtime/http/runtime/operation-context.ts";
import { traceApiOperation } from "@xsaas/saas-server/runtime/http/runtime/operation-trace.ts";
import { enforceHttpRequestPolicy } from "@xsaas/saas-server/runtime/http/runtime/request-policy.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import type { BrowserOperationPolicy } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { applyRateLimitHeaders } from "@xsaas/saas-server/runtime/operation/rate-limit-headers.ts";

export function createBrowserHttpOperation(dependencies: HttpOperationDependencies) {
  return function browserHttpOperation(policy: BrowserOperationPolicy & { operationId: string }): [MiddlewareHandler<ApiEnv>] {
    return [async (c, next) => {
      c.set("responseCacheControl", policy.http?.cacheControl);
      if (policy.http?.cacheControl) {
        c.header("cache-control", policy.http.cacheControl);
      }
      const operation = await createHttpOperationContext({ c, policy, ...dependencies });
      c.set("operationContext", operation);
      return runWithHttpOperation({ operation, method: c.req.method, run: async () => {
        await traceApiOperation({
          c,
          next,
          operation: { operationId: policy.operationId, surface: "app", scope: null, audience: "account" },
          guard: async () => {
            const admitRequest = () => enforceHttpRequestPolicy({ request: c.req.raw, policy: policy.http });
            // RPC projections reject foreign/bearer traffic before session lookup; native REST retains identity-first refusal.
            const requestFirst = policy.http?.bodyType === "rpc";
            if (requestFirst) {
              await admitRequest();
            }
            const quota = await operation.authorize();
            if (quota) {
              c.set("rateLimitQuota", quota);
            }
            if (!requestFirst) {
              await admitRequest();
            }
          },
        });
        if (policy.http?.cacheControl) {
          c.res.headers.set("cache-control", policy.http.cacheControl);
        }
        applyRateLimitHeaders({ headers: c.res.headers, quota: c.get("rateLimitQuota") });
      } });
    }];
  };
}
