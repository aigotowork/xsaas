import "server-only";
import type { MiddlewareHandler } from "hono";
import { createPolicyMarker } from "@xsaas/saas-server/runtime/http/runtime/operation-policy.ts";
import { traceApiOperation } from "@xsaas/saas-server/runtime/http/runtime/operation-trace.ts";
import { createHttpOperationContext, runWithHttpOperation, type HttpOperationDependencies } from "@xsaas/saas-server/runtime/http/runtime/operation-context.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import type { AdminIdentity } from "@xsaas/saas-server/modules/administration/admin-principal/contracts.ts";
import type { AdminScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import type { OperationRateLimitPolicy } from "@xsaas/saas-server/contracts/operation-policy.ts";
import { applyRateLimitHeaders } from "@xsaas/saas-server/runtime/operation/rate-limit-headers.ts";

const adminPolicyMarker = createPolicyMarker<AdminOperationPolicy>("__adminOperationPolicy");

/** @aiPurpose Bind internal admission to the owning application's live identity and request capabilities. @aiUsage Construct once per API graph; providers resolve only inside the admitted invocation. */
export function createAdminOperation({ createIdentity, ...http }: AdminOperationDependencies) {
  return function adminOperation(policy: AdminOperationPolicy): [MiddlewareHandler<ApiEnv>] {
    const guard: MiddlewareHandler<ApiEnv> = async (c, next) => {
      const operation = await createHttpOperationContext({
        ...http,
        c,
        policy: { ...policy, auth: "admin", serverAction: false },
        // Internal bearer admission never enters the browser cookie branch.
        authorizeAdmin: () => createIdentity().assertPrincipal({ scope: policy.scope }),
      });
      c.set("operationContext", operation);
      return runWithHttpOperation({ operation, method: c.req.method, run: async () => {
        await traceApiOperation({
          c,
          next,
          operation: { ...policy, surface: "admin", audience: "account" },
          guard: async () => {
            const quota = await operation.authorize();
            if (quota) {
              c.set("rateLimitQuota", quota);
            }
          },
        });
        applyRateLimitHeaders({ headers: c.res.headers, quota: c.get("rateLimitQuota") });
      } });
    };
    return [adminPolicyMarker.carry({ guard, policy })];
  };
}

/** The policy a mounted internal handler declares, for the route-table audits. */
export function readAdminOperationPolicy(handler: unknown): AdminOperationPolicy | undefined {
  return adminPolicyMarker.read(handler);
}

interface AdminOperationDependencies extends HttpOperationDependencies {
  createIdentity: () => AdminIdentity;
}

interface AdminOperationPolicy extends OperationRateLimitPolicy {
  operationId: string;
  /** Internal operations always declare a scope from their separate catalog. */
  scope: AdminScope;
}
