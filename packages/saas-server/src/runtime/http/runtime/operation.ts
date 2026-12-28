import "server-only";

import type { MiddlewareHandler } from "hono";

import { authedRateLimit } from "@xsaas/saas-server/runtime/http/middleware/rate-limit.ts";
import { createPolicyMarker } from "@xsaas/saas-server/runtime/http/runtime/operation-policy.ts";
import { traceApiOperation } from "@xsaas/saas-server/runtime/http/runtime/operation-trace.ts";
import { createHttpOperationContext, runWithHttpOperation, type HttpOperationDependencies } from "@xsaas/saas-server/runtime/http/runtime/operation-context.ts";
import { enforceHttpRequestPolicy } from "@xsaas/saas-server/runtime/http/runtime/request-policy.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import type { PublicOperationPolicy } from "@xsaas/saas-server/contracts/public-operation.ts";
import { applyRateLimitHeaders } from "@xsaas/saas-server/runtime/operation/rate-limit-headers.ts";

interface ApiOperationPolicy extends PublicOperationPolicy {
  operationId: string;
}

const policyMarker = createPolicyMarker<ApiOperationPolicy>("__apiOperationPolicy");

export function createApiOperation({ authenticate, ...dependencies }: ApiOperationDependencies) {
  return function apiOperation(policy: ApiOperationPolicy): [MiddlewareHandler<ApiEnv>] {
    const guard: MiddlewareHandler<ApiEnv> = async (c, next) => {
      c.set("responseCacheControl", policy.http?.cacheControl);
      if (policy.http?.cacheControl) {
        c.header("cache-control", policy.http.cacheControl);
      }
      const operation = await createHttpOperationContext({ c, policy, ...dependencies });
      c.set("operationContext", operation);
      const run = async () => {
        await traceApiOperation({
          c,
          next,
          operation: { ...policy, surface: "public" },
          guard: async () => {
            const quota = await operation.authorize();
            if (quota) {
              c.set("rateLimitQuota", quota);
            }
            await enforceHttpRequestPolicy({ request: c.req.raw, policy: policy.http });
          },
        });
        if (policy.http?.cacheControl) {
          c.res.headers.set("cache-control", policy.http.cacheControl);
        }
        applyRateLimitHeaders({ headers: c.res.headers, quota: c.get("rateLimitQuota") });
      };

      return runWithHttpOperation({ operation, method: c.req.method, run: async () => {
        if (policy.auth === "bearer") {
          return authenticate(c, async () => {
            await authedRateLimit(c, run);
          });
        }

        return run();
      } });
    };

    return [policyMarker.carry({ guard, policy })];
  };
}

export interface ApiOperationDependencies extends HttpOperationDependencies {
  authenticate: MiddlewareHandler<ApiEnv>;
}

export function readOperationPolicy(handler: unknown): ApiOperationPolicy | undefined {
  return policyMarker.read(handler);
}
