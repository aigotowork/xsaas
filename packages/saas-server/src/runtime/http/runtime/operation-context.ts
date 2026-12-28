import "server-only";

import type { Context } from "hono";
import { parse as parseCookieHeader } from "hono/utils/cookie";
import { parseSetCookieHeader } from "better-auth/cookies";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { isEnabledLocale, LOCALE_COOKIE_NAME, LOCALE_HEADER_NAME } from "@xsaas/app/config/i18n/config.ts";
import { resolveRequestLocale } from "@xsaas/i18n/routing/resolve-locale.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { createOperationContext, type OperationAudienceGuard, type OperationCapabilityGuard, type OperationContext, type OperationPolicy } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";
import { getIP } from "@xsaas/saas-server/runtime/utils/http/get-IP.ts";
import { runWithRequestTransport } from "@xsaas/saas-server/runtime/utils/http/request-transport.ts";
import { runWithCookieSession } from "@xsaas/saas-server/modules/identity/auth/cookie-session-scope.ts";
import { runWithRequestReadScope } from "@xsaas/saas-cloudflare/runtime/request-read-scope.ts";
import { identifyInvocation, markInvocationPhase } from "@xsaas/saas-cloudflare/observability/invocation.ts";

const FORWARDED_OPERATION_HEADERS = ["cache-control", "cache-tag", "vary", "pragma", "expires"] as const;

export async function createHttpOperationContext({ c, policy, authorizeAdmin, assertCapability, assertAudience, readCookieSession, isLiveAdmin, createAnalyticsAttribution }: {
  c: Context<ApiEnv>;
  policy: OperationPolicy;
  authorizeAdmin?: () => Promise<{ userId: string }>;
} & HttpOperationDependencies) {
  identifyInvocation({ operationId: "operationId" in policy && typeof policy.operationId === "string" ? policy.operationId : undefined });
  markInvocationPhase("context");
  let admissionSession: Promise<CookieSession | null> | undefined;
  const admissionHeaders = new Headers(c.req.raw.headers);
  const requestHeaders = new Headers(c.req.raw.headers);
  const requestCookies = new Map(Object.entries(parseCookieHeader(requestHeaders.get("cookie") ?? "")));
  let readAttribution: ReturnType<NonNullable<HttpOperationDependencies["createAnalyticsAttribution"]>> | undefined;
  const getAdmissionSession = () => admissionSession ??= readCookieSession({ headers: admissionHeaders });
  const getCookieSession = () => readCookieSession({ headers: new Headers(requestHeaders) });
  const authorizeSession = async (requirement: "required" | "verified") => {
    const current = await getAdmissionSession();
    if (!current) {
      throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
    }
    if (requirement === "verified" && !current.user.emailVerified) {
      throw new ActionError("FORBIDDEN", { key: "Client.Errors.emailVerificationRequired" });
    }
    return { userId: current.userId };
  };
  return createOperationContext({
    policy,
    assertCapability,
    assertAudience,
    authorizeAdmin: authorizeAdmin ?? (policy.auth === "admin" ? async () => {
      const current = await authorizeSession("required");
      if (!await isLiveAdmin({ userId: current.userId })) {
        throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
      }
      return current;
    } : undefined),
    // Bearer HTTP must never take the session-admission branch used by browser Actions.
    authorizeSession: policy.auth === "session" || policy.auth === "verified" ? authorizeSession : undefined,
    getOptionalUserId: async () => (await getAdmissionSession())?.userId,
    getCookieSession,
    clientIp: await getIP(c.req.raw.headers),
    teamId: c.req.param("teamId"),
    getLocale: async () => {
      const forwardedLocale = "http" in policy && policy.http?.bodyType === "rpc" ? c.req.header(LOCALE_HEADER_NAME) : undefined;
      if (isEnabledLocale(forwardedLocale)) {
        return forwardedLocale;
      }
      return resolveRequestLocale({
        pathname: new URL(c.req.url).pathname,
        cookieLocale: parseCookieHeader(c.req.header("cookie") ?? "", LOCALE_COOKIE_NAME)[LOCALE_COOKIE_NAME],
        acceptLanguage: c.req.header("accept-language") ?? null,
      }).locale;
    },
    getAnalyticsAttribution: async (input) => {
      if (!createAnalyticsAttribution) {
        return { sourceSurface: "rest", contextId: null };
      }
      readAttribution ??= createAnalyticsAttribution();
      return { ...await readAttribution({ ...input, headers: new Headers(c.req.raw.headers) }), sourceSurface: "rest" };
    },
    getRequestHeaders: async () => new Headers(requestHeaders),
    applyResponseHeaders: async (responseHeaders) => {
      // Write through the response so Hono retains provider cookies and resource metadata.
      const outgoingHeaders = c.res.headers;
      for (const value of responseHeaders.getSetCookie()) {
        outgoingHeaders.append("set-cookie", value);
        for (const [name, attributes] of parseSetCookieHeader(value)) {
          const maxAge = attributes["max-age"];
          const expired = maxAge !== undefined ? maxAge <= 0 : attributes.expires !== undefined && attributes.expires.getTime() <= Date.now();
          if (expired) {
            requestCookies.delete(name);
          } else {
            requestCookies.set(name, attributes.value);
          }
        }
      }
      requestHeaders.set("cookie", Array.from(requestCookies, ([name, value]) => `${name}=${encodeURIComponent(value ?? "")}`).join("; "));
      for (const name of FORWARDED_OPERATION_HEADERS) {
        const value = responseHeaders.get(name);
        if (value !== null) {
          outgoingHeaders.set(name, value);
        }
      }
    },
  });
}

export interface HttpOperationDependencies {
  assertCapability?: OperationCapabilityGuard;
  assertAudience?: OperationAudienceGuard;
  readCookieSession(input: { headers: Headers }): Promise<CookieSession | null>;
  isLiveAdmin(input: { userId: string }): Promise<boolean>;
  createAnalyticsAttribution?: () => (input: { userId: string; headers: Headers }) => ReturnType<OperationContext["getAnalyticsAttribution"]>;
}

/** Admission, providers, service effects and response completion share this invocation. */
export function runWithHttpOperation<T>({ operation, method, run }: { operation: OperationContext; method: string; run: () => T }): T {
  const { getCookieSession, getRequestHeaders, applyResponseHeaders } = operation;
  if (!getCookieSession || !getRequestHeaders || !applyResponseHeaders) {
    throw new Error("HTTP operation requires session and header capabilities.");
  }
  return runWithRequestReadScope({ method, run: () => runWithCookieSession({ readSession: getCookieSession,
    run: () => runWithRequestTransport({ getRequestHeaders, applyResponseHeaders, run }),
  }) });
}
