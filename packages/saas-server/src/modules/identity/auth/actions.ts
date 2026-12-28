/** @aiPurpose Invoke admitted native authentication endpoints through required transport capabilities. */
import "server-only";
import { SITE_URL } from "@xsaas/app/config/constants.ts";
import type { AuthActions } from "./contracts";
import { runWithValidatedAuthAction } from "./action-context";

export function createAuthActions({ auth, readRequestHeaders, applyResponseHeaders }: {
  auth: { handler(request: Request): Promise<Response> };
  readRequestHeaders(): Promise<Headers>;
  applyResponseHeaders(headers: Headers): Promise<void>;
}): AuthActions {
  return { call: async ({ path, body, method = "POST" }) => {
    const requestHeaders = await readRequestHeaders();
    requestHeaders.set("origin", SITE_URL);
    requestHeaders.set("content-type", "application/json");
    const response = await runWithValidatedAuthAction(() => auth.handler(new Request(new URL(`/api/auth${path}`, SITE_URL), {
      method, headers: requestHeaders, body: body === undefined ? undefined : JSON.stringify(body),
    })));
    await applyResponseHeaders(response.headers);
    return response;
  } };
}
