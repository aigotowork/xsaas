import "server-only";

import { ExternalTokenError } from "@cloudflare/workers-oauth-provider";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { ApiKeyBearerProps } from "../contracts";

// The single auth funnel's API-key half: a bearer token that is not one of the provider's own gets
// one chance to be recognized as an API key. Returning props authenticates the request; null yields
// the provider's standard `invalid_token` response, including the RFC 9728 discovery header.
export async function resolveApiKeyToken({ token, getApiKeyPrincipal }: {
  token: string;
  getApiKeyPrincipal(secret: string): Promise<ApiPrincipal | null>;
}): Promise<{ props: ApiKeyBearerProps } | null> {
  let principal;
  try {
    principal = await getApiKeyPrincipal(token);
  } catch (error) {
    if (error instanceof ActionError && error.code === "SERVICE_UNAVAILABLE") {
      const unavailable = new ExternalTokenError("temporarily_unavailable", {
        description: "API Key authentication is temporarily unavailable.",
        statusCode: 503,
        headers: { "Cache-Control": "no-store" },
      });
      unavailable.cause = error;
      console.error("API Key authentication unavailable", error);
      throw unavailable;
    }
    throw error;
  }

  if (!principal) {
    return null;
  }

  return { props: { credentialKind: "api-key", principal } satisfies ApiKeyBearerProps };
}
