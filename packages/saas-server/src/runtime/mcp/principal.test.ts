import { beforeEach, expect, test, vi } from "vitest";

import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { runWithPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { BearerPrincipalResolver } from "@xsaas/saas-server/modules/oauth/index.ts";
import { requireMcpPrincipal, resolveMcpPrincipal } from "./principal";

const { getMcpAuthContext } = vi.hoisted(() => ({ getMcpAuthContext: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("agents/mcp/server", () => ({ getMcpAuthContext }));

beforeEach(() => {
  vi.resetAllMocks();
});

test("explicit HTTP props are forwarded to the selected resolver before an auth context exists", async () => {
  const props = { credentialKind: "oauth-grant", userId: "user-1" };
  const principal = credential("user-1");
  const resolveBearerPrincipal = vi.fn<BearerPrincipalResolver>().mockResolvedValue(principal);

  expect(await resolveMcpPrincipal({ props, resolveBearerPrincipal })).toBe(principal);
  expect(resolveBearerPrincipal).toHaveBeenCalledExactlyOnceWith(props);
  expect(getMcpAuthContext).not.toHaveBeenCalled();
});

test("a server factory resolves auth-context props when there is no inherited principal", async () => {
  const props = { credentialKind: "oauth-grant", userId: "user-2" };
  getMcpAuthContext.mockReturnValue({ props });
  const principal = credential("user-2");
  const resolveBearerPrincipal = vi.fn<BearerPrincipalResolver>().mockResolvedValue(principal);

  expect(await requireMcpPrincipal({ missingCredentialMessage: "Missing credential.", resolveBearerPrincipal })).toBe(principal);
  expect(resolveBearerPrincipal).toHaveBeenCalledExactlyOnceWith(props);
});

test("the admitted request principal reaches the factory without a second credential read", async () => {
  const principal = credential("user-1");
  const resolveBearerPrincipal = vi.fn<BearerPrincipalResolver>();

  const resolved = await runWithPrincipal(principal, () => requireMcpPrincipal({
    missingCredentialMessage: "Missing credential.",
    resolveBearerPrincipal,
  }));

  expect(resolved).toBe(principal);
  expect(resolveBearerPrincipal).not.toHaveBeenCalled();
  expect(getMcpAuthContext).not.toHaveBeenCalled();
});

test("null refuses admission and resolver errors propagate unchanged", async () => {
  const resolveBearerPrincipal = vi.fn<BearerPrincipalResolver>().mockResolvedValue(null);
  expect(await resolveMcpPrincipal({ resolveBearerPrincipal })).toBeNull();
  await expect(requireMcpPrincipal({ missingCredentialMessage: "Missing credential.", resolveBearerPrincipal }))
    .rejects.toThrow("Missing credential.");

  const error = new Error("Credential state unavailable.");
  resolveBearerPrincipal.mockRejectedValue(error);
  await expect(resolveMcpPrincipal({ resolveBearerPrincipal })).rejects.toBe(error);
});

function credential(userId: string): ApiPrincipal {
  return {
    kind: "oauth-grant", clientId: "client-1", userId,
    user: {} as ApiPrincipal["user"], teams: [], scopes: [], audience: { type: "personal" },
  };
}
