import "server-only";

import { Hono } from "hono";

import { createPublicContractRoutes, type PublicContextProviders } from "@xsaas/app/generated/http/public-router.ts";
import { createApiOperation, type ApiOperationDependencies } from "@xsaas/saas-server/runtime/http/runtime/operation.ts";
import { problemJsonErrorHandler, problemJsonNotFoundHandler } from "@xsaas/saas-server/runtime/http/middleware/problem-json.ts";
import type { ApiApp, ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { API_BASE_PATH, API_OPENAPI_SPEC_METHODS, API_OPENAPI_SPEC_PATH } from "@xsaas/app/config/constants.ts";

const OPENAPI_ROUTE = API_OPENAPI_SPEC_PATH.slice(API_BASE_PATH.length);

// Contract domains generate the complete public router; this seam is for non-contract routes.
// Operation policy owns authentication regardless of URL prefix.
// oxlint-disable project/no-unused-module-exports -- Template extension point.
// fallow-ignore-next-line unused-export -- Intentionally empty until a fork mounts its own routes.
export function registerCustomRoutes(__app: ApiApp): void {}
// oxlint-enable project/no-unused-module-exports

export function createApiApp({ providers, ...operationDependencies }: ApiDependencies): ApiApp {
  const app = new Hono<ApiEnv>().basePath(API_BASE_PATH);

  app.onError(problemJsonErrorHandler);
  app.notFound(problemJsonNotFoundHandler);

  // Discovery has no operation policy and remains publicly readable on the same methods
  // the Worker's edge fast path answers.
  app.on([...API_OPENAPI_SPEC_METHODS], OPENAPI_ROUTE, async () => {
    // Lazy so this app never statically reaches the document the generator builds *from* this app,
    // and so no other route evaluates those bytes.
    const { apiDocumentResponse } = await import("@xsaas/saas-server/runtime/http/openapi/document.ts");

    return apiDocumentResponse();
  });

  app.route("/", createPublicContractRoutes({ providers, guard: createApiOperation(operationDependencies) }));

  registerCustomRoutes(app);

  return app;
}

export interface ApiDependencies extends ApiOperationDependencies {
  providers: PublicContextProviders;
}
