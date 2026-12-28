import { expect, test, vi } from "vitest";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { principalFromBearerProps, type OAuthBearerProps } from "../index";

vi.mock("server-only", () => ({}));

test("provider API-key props are revalidated on every invocation without retaining a previous identity", async () => {
  const original = apiKeyPrincipal("owner");
  const current = { ...original, scopes: ["profile:read"] } satisfies ApiPrincipal;
  const revalidateApiKeyPrincipal = vi.fn<(principal: ApiPrincipal) => Promise<ApiPrincipal | null>>()
    .mockResolvedValueOnce(original)
    .mockResolvedValueOnce(current)
    .mockResolvedValueOnce(null);
  const getOAuthGrantPrincipal = vi.fn<(props: OAuthBearerProps) => Promise<ApiPrincipal | null>>();
  const dependencies = {
    props: { credentialKind: "api-key", principal: original },
    revalidateApiKeyPrincipal,
    getOAuthGrantPrincipal,
  };

  expect(await principalFromBearerProps(dependencies)).toBe(original);
  expect(await principalFromBearerProps(dependencies)).toBe(current);
  expect(await principalFromBearerProps(dependencies)).toBeNull();
  expect(revalidateApiKeyPrincipal).toHaveBeenCalledTimes(3);
  expect(revalidateApiKeyPrincipal).toHaveBeenCalledWith(original);
  expect(getOAuthGrantPrincipal).not.toHaveBeenCalled();
});

test("OAuth grant identity and effective token scopes reach only the selected grant reader", async () => {
  const props: OAuthBearerProps = {
    credentialKind: "oauth-grant", userId: "owner", clientId: "client", grantId: "grant", scopes: ["profile:read"],
  };
  const principal: ApiPrincipal = {
    kind: "oauth-grant", clientId: props.clientId, grantId: props.grantId, userId: props.userId,
    user: {} as ApiPrincipal["user"], teams: [], scopes: ["profile:read"], audience: { type: "personal" },
  };
  const revalidateApiKeyPrincipal = vi.fn<(principal: ApiPrincipal) => Promise<ApiPrincipal | null>>();
  const getOAuthGrantPrincipal = vi.fn<(props: OAuthBearerProps) => Promise<ApiPrincipal | null>>().mockResolvedValue(principal);

  expect(await principalFromBearerProps({ props, revalidateApiKeyPrincipal, getOAuthGrantPrincipal })).toBe(principal);
  expect(getOAuthGrantPrincipal).toHaveBeenCalledExactlyOnceWith(props);
  expect(revalidateApiKeyPrincipal).not.toHaveBeenCalled();
});

test("an authoritative credential-state failure propagates without a fallback or stale admission", async () => {
  const failure = new ActionError("SERVICE_UNAVAILABLE", "Credential state is unavailable.");
  const revalidateApiKeyPrincipal = vi.fn<(principal: ApiPrincipal) => Promise<ApiPrincipal | null>>().mockRejectedValue(failure);
  const getOAuthGrantPrincipal = vi.fn<(props: OAuthBearerProps) => Promise<ApiPrincipal | null>>();

  await expect(principalFromBearerProps({
    props: { credentialKind: "api-key", principal: apiKeyPrincipal("owner") },
    revalidateApiKeyPrincipal,
    getOAuthGrantPrincipal,
  })).rejects.toBe(failure);
  expect(getOAuthGrantPrincipal).not.toHaveBeenCalled();
});

function apiKeyPrincipal(userId: string): ApiPrincipal {
  return {
    kind: "api-key", keyId: "key", userId,
    user: {} as ApiPrincipal["user"], teams: [], scopes: [], audience: { type: "personal" },
  };
}
