/** @aiPurpose Adapt native request and response cookies only at the Vinext transport boundary. */
import "server-only";

import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { cookies, headers } from "next/headers";
import { runWithRequestTransport } from "@xsaas/saas-server/runtime/utils/http/request-transport.ts";
import { hasRequestReadScope, runWithRequestReadScope } from "@xsaas/saas-cloudflare/runtime/request-read-scope.ts";
import { runWithInvocationDiagnostics } from "@xsaas/saas-cloudflare/observability/invocation.ts";

/** Install callbacks before the native handler creates its own framework request scope. */
export function runWithFrameworkRequest<T>({ method, run }: { method: string; run: () => T }): T {
  const invoke = () => runWithInvocationDiagnostics(() => runWithRequestTransport({ getRequestHeaders: readFrameworkRequestHeaders, applyResponseHeaders: applyFrameworkResponseHeaders, run }));
  if ((method === "GET" || method === "HEAD") && hasRequestReadScope()) {
    return invoke();
  }
  return runWithRequestReadScope({ method, run: invoke });
}

/**
 * @aiPurpose Read framework headers with this invocation's latest mutable cookies.
 * @aiUsage Installed at framework entrypoints; never memoize across native auth mutations.
 */
export async function readFrameworkRequestHeaders(): Promise<Headers> {
  const [incomingHeaders, cookieStore] = await Promise.all([headers(), cookies()]);
  const requestHeaders = new Headers(incomingHeaders);
  requestHeaders.set("cookie", cookieStore.toString());
  return requestHeaders;
}

/**
 * @aiPurpose Apply all native Set-Cookie values to the framework response and mutable cookie store.
 * @aiUsage Call after native authentication or another cookie-producing effect; the next request-header read observes these writes.
 */
export async function applyFrameworkResponseHeaders(responseHeaders: Headers): Promise<void> {
  const cookieStore = await cookies();
  for (const value of responseHeaders.getSetCookie()) {
    for (const [name, attributes] of parseSetCookieHeader(value)) {
      cookieStore.set(name, attributes.value, toCookieOptions(attributes));
    }
  }
}
