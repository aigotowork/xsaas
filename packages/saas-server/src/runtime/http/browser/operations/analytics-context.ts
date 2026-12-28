import "server-only";
import { implement } from "@orpc/server";
import { parse, serialize } from "hono/utils/cookie";
import type { ApplicationAnalytics } from "@xsaas/saas-server/composition/analytics/contracts.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { analyticsContextContract } from "@xsaas/saas-server/contracts/browser/analytics-context.ts";
import { ANALYTICS_LIMITS, selectAnalyticsContextReplacement } from "@xsaas/saas-server/modules/analytics/index.ts";
import { ANALYTICS_CONTEXT_COOKIE } from "@xsaas/saas-server/modules/analytics/server/index.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { shouldUseSecureCookies } from "@xsaas/saas-server/runtime/utils/http/cookie-security.ts";

const implementation = implement(analyticsContextContract).$context<AnalyticsContext>().use(operationMiddleware);

export const analyticsContextRouter = implementation.router({
  syncAnalyticsContext: implementation.syncAnalyticsContext.handler(async ({ input, context }) => {
    if (!getServerConfig().analytics.browserEnabled) {
      return { contextId: null };
    }
    const userId = (await context.operation.getCookieSession?.())?.user?.id ?? null;
    const store = await readContextCookies(context.operation);
    const previousToken = store[ANALYTICS_CONTEXT_COOKIE];
    const replacement = selectAnalyticsContextReplacement({ previousToken: previousToken ?? null, nextToken: input.contextToken });
    const contextId = await context.analytics.contexts.sync({ ...input, userId,
      ...(replacement === "revoke-previous" ? { previousToken } : {}),
    });
    if (contextId) {
      await writeContextCookie({ operation: context.operation, value: input.contextToken, maxAge: Math.floor(ANALYTICS_LIMITS.contextAgeMs / 1000) });
    }
    return { contextId };
  }),
  revokeAnalyticsContext: implementation.revokeAnalyticsContext.handler(async ({ input, context }) => {
    const store = await readContextCookies(context.operation);
    const cookieToken = store[ANALYTICS_CONTEXT_COOKIE];
    const contextToken = input.contextToken ?? cookieToken;
    if (contextToken) {
      await context.analytics.contexts.revoke(contextToken);
    }
    if (contextToken && cookieToken === contextToken) {
      await writeContextCookie({ operation: context.operation, value: "", maxAge: 0 });
    }
    return { revoked: true };
  }),
});

async function readContextCookies(operation: OperationContext) {
  if (!operation.getRequestHeaders) {
    throw new Error("Analytics context requires request headers.");
  }
  return parse((await operation.getRequestHeaders()).get("cookie") ?? "");
}

async function writeContextCookie({ operation, value, maxAge }: { operation: OperationContext; value: string; maxAge: number }): Promise<void> {
  if (!operation.applyResponseHeaders) {
    throw new Error("Analytics context requires response headers.");
  }
  const cookie = serialize(ANALYTICS_CONTEXT_COOKIE, value, { httpOnly: true, sameSite: "lax", secure: await shouldUseSecureCookies(), path: "/", maxAge });
  await operation.applyResponseHeaders(new Headers({ "set-cookie": cookie }));
}

interface AnalyticsContext {
  operation: OperationContext;
  analytics: ApplicationAnalytics;
}
