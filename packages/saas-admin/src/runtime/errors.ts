import { isRouteErrorResponse, redirect as routerRedirect } from "react-router";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

/** @aiPurpose Preserve native missing-resource semantics in browser route loaders. @aiUsage Throw after an authorized read reports a missing resource or an invalid route identity. */
export function notFound(): never {
  throw new Response(null, { status: 404 });
}

/** @aiPurpose Match stable transport codes without relying on a server-side class identity. @aiUsage Use at explicit route error boundaries. */
export function isAdminError({ error, code }: { error: unknown; code: string }): boolean {
  return error !== null && typeof error === "object" && "code" in error && error.code === code;
}

/** @aiPurpose Interpret canonical HTTP and native resource errors consistently. @aiUsage Route boundaries use this status before offering a retry or sign-in link. */
export function adminErrorStatus(error: unknown): number {
  if (error instanceof Response || isRouteErrorResponse(error)) {
    return error.status;
  }
  if (isAdminError({ error, code: "NOT_AUTHORIZED" }) || isAdminError({ error, code: "UNAUTHORIZED" })) {
    return 401;
  }
  if (isAdminError({ error, code: "FORBIDDEN" })) {
    return 403;
  }
  if (error !== null && typeof error === "object" && "code" in error && typeof error.code === "string"
    && (error.code === "NOT_FOUND" || error.code.toLowerCase().endsWith("_not_found"))) {
    return 404;
  }
  return 500;
}

/** @aiPurpose Keep refusal and cancellation out of generic read-failed fallbacks. @aiUsage Invoke before rendering a recoverable data-store error. */
export function rethrowAdminAdmission(error: unknown): void {
  if (error instanceof Response || (error instanceof Error && error.name === "AbortError")) {
    throw error;
  }
  const status = adminErrorStatus(error);
  if (status === 401 || status === 403) {
    throw new Response(null, { status });
  }
}

/** @aiPurpose Redirect within the owning locale-basename router. @aiUsage Browser loaders pass an internal href; React Router adds the locale exactly once. */
export function redirect({ href }: { href: string; locale: Locale }): never {
  throw routerRedirect(href);
}
