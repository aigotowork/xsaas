import "server-only";

import { RPCHandler } from "@orpc/server/fetch";
import type { AnyProcedure, InferRouterInitialContext } from "@orpc/server";
import { Hono, type Context } from "hono";

import { BROWSER_RPC_BASE_PATH, isBrowserHttpOperation, projectBrowserHttpPolicy } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import type { OperationContext, OperationPolicy } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { createBrowserHttpOperation } from "@xsaas/saas-server/runtime/http/runtime/browser-operation.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { mapBrowserProblem } from "./browser-errors";
import { toProblemResponse } from "@xsaas/saas-server/runtime/operation/errors.ts";
import { applyRateLimitHeaders } from "@xsaas/saas-server/runtime/operation/rate-limit-headers.ts";
import { runWithHttpOperation } from "@xsaas/saas-server/runtime/http/runtime/operation-context.ts";
import { invocationDiagnostics } from "../../middleware/invocation";
import { identifyInvocation, markInvocationPhase } from "@xsaas/saas-cloudflare/observability/invocation.ts";

/** @aiPurpose Project native procedures into private cookie HTTP without copying operations or schema definitions.
 * @aiUsage Supply the selected domain's context factory; mount at the same absolute basePath used by the generated browser client. */
export function createBrowserRpcRoutes<Router extends Record<string, AnyProcedure>>({ router, basePath = BROWSER_RPC_BASE_PATH, guard, createContext }: {
  router: Router;
  basePath?: `/${string}`;
  guard: ReturnType<typeof createBrowserHttpOperation>;
  createContext: (context: Context<ApiEnv>) => Omit<InferRouterInitialContext<Router>, "operation"> | Promise<Omit<InferRouterInitialContext<Router>, "operation">>;
}) {
  const app = new Hono<ApiEnv>();
  app.use("*", invocationDiagnostics);
  app.onError(async (error, c) => {
    const operation = c.get("operationContext");
    const complete = async () => {
      const { problem } = await mapBrowserProblem({ error, operation });
      const response = toProblemResponse(problem);
      response.headers.set("cache-control", "private, no-store");
      applyRateLimitHeaders({ headers: response.headers, quota: c.get("rateLimitQuota") });
      return response;
    };
    return operation ? runWithHttpOperation({ operation, method: c.req.method, run: complete }) : complete();
  });
  const identifiers = new Set<string>();
  for (const procedure of Object.values(router)) {
    const { route, meta } = procedure["~orpc"];
    const policy = meta as OperationPolicy;
    if (!isBrowserHttpOperation(policy)) {
      continue;
    }
    const operationId = route.operationId;
    if (!operationId || !/^[a-zA-Z_$][\w$]*$/.test(operationId) || identifiers.has(operationId)) {
      throw new Error("Cookie HTTP requires distinct native operation identifiers.");
    }
    identifiers.add(operationId);
    const handler = new RPCHandler<BrowserRpcTransportContext>({ [operationId]: procedure }, {
      ...browserRpcSerialization,
      clientInterceptors: [({ next, context }) => {
        context.procedureInvoked = true;
        return next();
      }],
      interceptors: [async ({ next, ...options }) => {
        const { request, context } = options;
        try {
          return await next({ ...options, request: { ...request, body: async () => {
            // Inspect only the native decoder's existing read, without another clone/read or a wire parser.
            const body = await request.body();
            context.bodyDecoded = true;
            return body;
          } } });
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") {
            throw error;
          }
          const malformed = !context.procedureInvoked && (error instanceof SyntaxError || context.bodyDecoded);
          const failure = malformed ? new ActionError("INPUT_PARSE_ERROR", { key: "Client.Errors.invalidInput" }) : error;
          const { problem, error: reportedError } = await mapBrowserProblem({ error: failure, procedure, operation: context.operation, inputDecode: !context.procedureInvoked });
          context.reportError(reportedError);
          // A value-free problem response also covers output-validation failures containing secrets.
          return {
            matched: true,
            response: { status: problem.status, headers: problem.headers, body: new Blob([JSON.stringify(problem.body)]).stream() },
          };
        }
      }],
    });
    app.post(`${basePath}/${operationId}`, (c, next) => {
      identifyInvocation({ operationId });
      return next();
    }, ...guard({ ...projectBrowserHttpPolicy(policy), operationId }), async (c) => {
      const operation = c.get("operationContext");
      markInvocationPhase("provider");
      const context = {
        ...await createContext(c), operation, procedureInvoked: false, bodyDecoded: false,
        reportError: (error: Error) => {
          c.error = error;
        },
      };
      markInvocationPhase("decode");
      const result = await handler.handle(c.req.raw, { prefix: basePath, context });
      return result.matched ? result.response : c.notFound();
    });
  }
  return app;
}

interface BrowserRpcTransportContext {
  operation: OperationContext;
  procedureInvoked: boolean;
  bodyDecoded: boolean;
  reportError(error: Error): void;
}
