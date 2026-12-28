/** @aiPurpose Bind native authentication to explicitly supplied HTTP request and response capabilities. */
import "server-only";
import { createAuthActions } from "@xsaas/saas-server/modules/identity/auth/actions.ts";
import type { AuthActions } from "@xsaas/saas-server/modules/identity/auth/contracts.ts";
import { createApplicationAuth } from "./auth";

/** @aiPurpose Reuse native auth policy for cookie HTTP without Next request APIs. @aiUsage Supply trusted headers and forward every native Set-Cookie value before returning the response. */
export function createRequestAuthActions({ readRequestHeaders, applyResponseHeaders }: {
  readRequestHeaders(): Promise<Headers>;
  applyResponseHeaders(headers: Headers): Promise<void>;
}): AuthActions {
  return createAuthActions({ auth: createApplicationAuth(), readRequestHeaders, applyResponseHeaders });
}
