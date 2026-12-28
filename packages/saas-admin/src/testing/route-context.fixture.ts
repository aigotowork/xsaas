import { QueryClient } from "@tanstack/react-query";
import type { LoaderFunctionArgs } from "react-router";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { AdminRouteContext } from "../composition/contracts";

/** @aiPurpose Supply a fresh identity-scoped query owner for router regression cases. @aiUsage Each case clears its client after completing or cancelling reads. */
export function adminRouteContext(overrides: Partial<AdminRouteContext> = {}): AdminRouteContext {
  return {
    identity: "admin-session", actor: { userId: "admin-user" }, locale: DEFAULT_LOCALE,
    queryClient: new QueryClient(), capabilities: { cms: true }, ...overrides,
  };
}

/** @aiPurpose Supply the owning router's complete loader arguments in isolated source tests. @aiUsage Pass the matched route pattern, request and parameters; the navigation URL follows the request. */
export function adminLoaderArgs({ request, pattern, params = {} }: {
  request: Request;
  pattern: string;
  params?: LoaderFunctionArgs["params"];
}): LoaderFunctionArgs<Record<string, never>> {
  return { request, url: new URL(request.url), pattern, params, context: {} };
}
