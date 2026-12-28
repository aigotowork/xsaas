import "server-only";

import { OpenAPIHandler } from "@orpc/openapi/fetch";
import type { AnyProcedure, InferRouterInitialContext } from "@orpc/server";
import { Hono, type Context, type MiddlewareHandler } from "hono";

import { mapContractError } from "@xsaas/saas-server/runtime/http/runtime/contracts/contract-errors.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { invocationDiagnostics } from "../../middleware/invocation";
import { identifyInvocation, markInvocationPhase } from "@xsaas/saas-cloudflare/observability/invocation.ts";

/** Mount native oRPC HTTP handlers behind the operation policy. */
export function createContractRoutes<Router extends Record<string, AnyProcedure>, Policy extends object>({ router, basePath, guard, createContext }: {
  router: Router;
  basePath: string;
  guard: (policy: Policy & { operationId: string }) => [MiddlewareHandler<ApiEnv>];
} & ContractContextOptions<Router>) {
  const app = new Hono<ApiEnv>();
  app.use("*", invocationDiagnostics);

  for (const procedure of Object.values(router)) {
    const { route, meta } = procedure["~orpc"];
    if (!route.path || !route.method || !route.operationId || !route.path.startsWith(`${basePath}/`)) {
      throw new Error("A contract procedure must declare its method, operationId and surface path.");
    }

    const handler = new OpenAPIHandler<ContractTransportContext>({ operation: procedure }, {
      clientInterceptors: [({ next, context }) => {
        context.procedureInvoked = true;
        return next();
      }],
      interceptors: [async ({ next, context }) => {
        try {
          return await next();
        } catch (error) {
          const failure = mapContractError({ error, procedure, inputDecode: !context.procedureInvoked });
          context.reportError(failure.error);
          const { problem } = failure;
          // Native fetch serialization assigns application/json to object bodies; streaming preserves the problem media type.
          return { matched: true, response: { status: problem.status, headers: problem.headers, body: new Blob([JSON.stringify(problem.body)]).stream() } };
        }
      }],
    });
    const path = route.path.slice(basePath.length).replace(/\{([^}]+)\}/g, ":$1");

    app.on(route.method, path, (c, next) => {
      identifyInvocation({ operationId: route.operationId });
      return next();
    }, ...guard({ ...meta, operationId: route.operationId } as Policy & { operationId: string }), async function validator(c) {
      markInvocationPhase("provider");
      const context = {
        ...await createContext?.(c),
        operation: c.get("operationContext"),
        procedureInvoked: false,
        reportError: (error: Error) => {
          c.error = error;
        },
      };
      markInvocationPhase("decode");
      const result = await handler.handle(c.req.raw, { context });
      return result.matched ? result.response : c.notFound();
    });
  }

  return app;
}

type ContractDependencies<Router extends Record<string, AnyProcedure>> = Omit<InferRouterInitialContext<Router>, "operation">;

interface ContractTransportContext {
  procedureInvoked: boolean;
  reportError: (error: Error) => void;
}

type ContractContextOptions<Router extends Record<string, AnyProcedure>> =
  Record<string, never> extends ContractDependencies<Router>
    ? { createContext?: (context: Context<ApiEnv>) => ContractDependencies<Router> | Promise<ContractDependencies<Router>> }
    : { createContext: (context: Context<ApiEnv>) => ContractDependencies<Router> | Promise<ContractDependencies<Router>> };
