/** @aiPurpose Build the internal API from explicit domain capability providers. */
import "server-only";

import { Hono, type MiddlewareHandler } from "hono";

import { createAdminContractRoutes, type AdminContextProviders } from "@xsaas/app/generated/http/admin-routes.ts";
import type { HttpOperationDependencies } from "@xsaas/saas-server/runtime/http/runtime/operation-context.ts";
import { problemJsonErrorHandler, problemJsonNotFoundHandler } from "@xsaas/saas-server/runtime/http/middleware/problem-json.ts";
import { authedRateLimit } from "@xsaas/saas-server/runtime/http/middleware/rate-limit.ts";
import type { ApiApp, ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { ADMIN_API_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { createAdminOperation } from "./operation";
import type { AdminIdentity } from "@xsaas/saas-server/modules/administration/admin-principal/contracts.ts";

// Separate graphs preserve independent documents, scope types and route tables.
// The Worker answers the guarded OpenAPI endpoint outside this operation router.
// Contract domains generate the mounts; this seam is for non-contract routes.
// oxlint-disable project/no-unused-module-exports -- Template extension point.
// fallow-ignore-next-line unused-export -- Intentionally empty until a fork mounts its own routes.
export function registerCustomAdminRoutes(__app: ApiApp): void {}
// oxlint-enable project/no-unused-module-exports

/** @aiPurpose Initialize one independent internal API graph. @aiUsage Supply request-scoped capability providers from the application entrypoint; construction never resolves them. */
export function createAdminApiApp({ authenticate, createIdentity, providers, ...http }: AdminApiDependencies): ApiApp {
  const app = new Hono<ApiEnv>().basePath(ADMIN_API_BASE_PATH);

  app.onError(problemJsonErrorHandler);
  app.notFound(problemJsonNotFoundHandler);

  app.use("*", authenticate);
  app.use("*", authedRateLimit);

  app.route("/", createAdminContractRoutes({
    guard: createAdminOperation({ createIdentity, ...http }),
    providers,
  }));

  registerCustomAdminRoutes(app);

  return app;
}

/** @aiPurpose State the business capabilities required by the internal API. @aiUsage Providers run inside the authorized request, never while registering the application. */
export interface AdminApiDependencies extends HttpOperationDependencies {
  authenticate: MiddlewareHandler<ApiEnv>;
  createIdentity: () => AdminIdentity;
  providers: AdminContextProviders;
}
