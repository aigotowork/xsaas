import "server-only";

import type { Context } from "hono";
import type { ApiApp, ApiEnv } from "../../types";
import { identifyInvocation, markInvocationPhase } from "@xsaas/saas-cloudflare/observability/invocation.ts";

/** The declaration supplies identity before graph acquisition; only the current call waits on the shared loader. */
export async function dispatchContract({ c, load, domain, operationId }: {
  c: Context<ApiEnv>;
  load: () => Promise<ApiApp>;
  domain: string;
  operationId: string;
}): Promise<Response> {
  identifyInvocation({ domain, operationId });
  markInvocationPhase("module");
  const app = await load();
  markInvocationPhase("dispatch");
  return app.fetch(c.req.raw, c.env, c.executionCtx);
}
