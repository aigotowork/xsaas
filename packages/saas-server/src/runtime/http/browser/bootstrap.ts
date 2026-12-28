/** @aiPurpose Bind private browser bootstrap reads to the existing session and configuration services. */
import "server-only";

import { implement } from "@orpc/server";
import { serialize } from "hono/utils/cookie";

import { AUTH_SESSION_PRESENT_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { SESSION_NO_STORE_CACHE_CONTROL } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { bootstrapContract } from "@xsaas/saas-server/contracts/browser/bootstrap.ts";
import type { PublicConfig } from "@xsaas/saas-server/contracts/configuration.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { BrowserSessionResponse } from "@xsaas/saas-server/modules/api/schemas/browser-bootstrap.schema.ts";

const bootstrapImplementation = implement(bootstrapContract)
  .$context<BootstrapContext>()
  .use(operationMiddleware);

/** @aiPurpose Preserve cookie-session and live-config bootstrap semantics over native oRPC HTTP. @aiUsage Mount only through the generated private browser HTTP routes. */
export const bootstrapRouter = bootstrapImplementation.router({
  getBrowserSession: bootstrapImplementation.getBrowserSession.handler(async ({ context: { operation, touchUserLastActiveAt } }): Promise<BrowserSessionResponse> => {
    if (!operation.getCookieSession || !operation.applyResponseHeaders) {
      throw new Error("Browser bootstrap requires an HTTP session context.");
    }

    const headers = new Headers({
      "Cache-Control": SESSION_NO_STORE_CACHE_CONTROL,
      Pragma: "no-cache",
      Expires: "0",
    });
    await operation.applyResponseHeaders(headers);

    const session = await operation.getCookieSession().catch(() => {
      throw new ActionError("SERVICE_UNAVAILABLE", "Session temporarily unavailable.");
    });

    if (session) {
      touchUserLastActiveAt(session.userId);
    } else {
      await operation.applyResponseHeaders(new Headers({
        "set-cookie": serialize(AUTH_SESSION_PRESENT_COOKIE_NAME, "", { path: "/", maxAge: 0 }),
      }));
    }

    return { session };
  }),
  getPublicConfig: bootstrapImplementation.getPublicConfig.handler(async ({ context }) => {
    try {
      return await context.getPublicConfig();
    } catch {
      throw new ActionError("SERVICE_UNAVAILABLE", "Configuration temporarily unavailable.");
    }
  }),
});

export interface BootstrapContext {
  operation: OperationContext;
  getPublicConfig(): Promise<PublicConfig>;
  touchUserLastActiveAt(userId: string): void;
}
