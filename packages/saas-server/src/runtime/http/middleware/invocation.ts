import "server-only";

import type { MiddlewareHandler } from "hono";
import type { ApiEnv } from "../types";
import { runWithInvocationDiagnostics, stampInvocationResponse } from "@xsaas/saas-cloudflare/observability/invocation.ts";

/** Covers direct native mounts as well as Worker dispatch; nested mounts retain the current id. */
export const invocationDiagnostics: MiddlewareHandler<ApiEnv> = (c, next) => runWithInvocationDiagnostics(async () => {
  await next();
  c.res = stampInvocationResponse(c.res);
});
