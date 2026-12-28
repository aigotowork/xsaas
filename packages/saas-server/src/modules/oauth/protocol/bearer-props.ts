import "server-only";

import { isApiPrincipal, type ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { ApiKeyBearerProps, OAuthBearerProps } from "../contracts";

// What the OAuth provider hands to `apiHandlers` on `ctx.props` once a bearer credential has been
// accepted. Both credential types converge on `principalFromBearerProps` below, so every entry
// door (`/api/v1`, `/mcp`) builds one principal shape regardless of how the caller authenticated.

type BearerProps = ApiKeyBearerProps | OAuthBearerProps;

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

// Every field each variant needs is checked here, not just the discriminant: an OAuth grant's props
// have been through the provider's KV and JSON, and a half-populated blob that reached the
// principal builder would authenticate a request with fields nothing downstream can trust.
function readBearerProps(props: unknown): BearerProps | null {
  if (!props || typeof props !== "object") {
    return null;
  }

  const candidate = props as Record<string, unknown>;

  if (candidate.credentialKind === "api-key") {
    return isApiPrincipal(candidate.principal)
      ? { credentialKind: "api-key", principal: candidate.principal }
      : null;
  }

  if (candidate.credentialKind !== "oauth-grant") {
    return null;
  }
  if (typeof candidate.userId !== "string" || !candidate.userId) {
    return null;
  }
  if (typeof candidate.clientId !== "string" || !candidate.clientId) {
    return null;
  }
  if (candidate.grantId !== undefined && typeof candidate.grantId !== "string") {
    return null;
  }
  if (candidate.scopes !== undefined && !isStringArray(candidate.scopes)) {
    return null;
  }

  return {
    credentialKind: "oauth-grant",
    userId: candidate.userId,
    clientId: candidate.clientId,
    grantId: candidate.grantId,
    scopes: candidate.scopes,
  };
}

// The single credential-kind → principal dispatch. API keys carry their resolved principal; an
// OAuth grant carries only identity + scopes, so its snapshot is looked up (cached) per grant.
export async function principalFromBearerProps({ props, revalidateApiKeyPrincipal, getOAuthGrantPrincipal }: {
  props: unknown;
  revalidateApiKeyPrincipal(principal: ApiPrincipal): Promise<ApiPrincipal | null>;
  getOAuthGrantPrincipal(props: OAuthBearerProps): Promise<ApiPrincipal | null>;
}): Promise<ApiPrincipal | null> {
  const bearerProps = readBearerProps(props);
  if (!bearerProps) {
    return null;
  }

  return bearerProps.credentialKind === "api-key"
    ? await revalidateApiKeyPrincipal(bearerProps.principal)
    : await getOAuthGrantPrincipal(bearerProps);
}
