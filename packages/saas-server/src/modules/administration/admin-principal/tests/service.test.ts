/** @aiPurpose Pin live administrator admission using isolated native stores and explicit principals. */
import { expect, test, vi } from "vitest";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { createAdminIdentity } from "../index";
import type { IdentityAuthorityRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";

vi.mock("server-only", () => ({}));

test("a demotion, ban or deletion ends authority despite the credential's admin snapshot", async () => {
  let authority: Awaited<ReturnType<IdentityAuthorityRepo["findAuthority"]>> = { role: ROLES_ENUM.ADMIN, bannedAt: null };
  const findAuthority = vi.fn(async () => authority);
  const principal = credential(["admin:read"]);
  const identity = createAdminIdentity({ store: { findAuthority }, currentPrincipal: () => principal });
  expect(await identity.assertPrincipal({ scope: "admin:read" })).toBe(principal);
  for (const next of [{ role: ROLES_ENUM.USER, bannedAt: null }, { role: ROLES_ENUM.ADMIN, bannedAt: new Date() }, null]) {
    authority = next;
    await expect(identity.assertPrincipal({ scope: "admin:read" })).rejects.toMatchObject({ code: "FORBIDDEN", message: "This credential is not authorized for administrative operations." });
  }
  expect(findAuthority).toHaveBeenCalledTimes(4);
  expect(findAuthority).toHaveBeenLastCalledWith({ userId: principal.userId });
});

test("team audiences fail before storage and reveal no internal scope detail", async () => {
  const store = { findAuthority: vi.fn() };
  const principal = { ...credential([]), audience: { type: "team" as const, teamId: "tenant" } };
  const identity = createAdminIdentity({ store, currentPrincipal: () => principal });
  await expect(identity.assertPrincipal({ scope: "admin:write" })).rejects.toMatchObject({ code: "FORBIDDEN", message: "This credential is not authorized for administrative operations." });
  expect(store.findAuthority).not.toHaveBeenCalled();
});

test("only live staff receive the missing-scope detail, and write-only credentials can enter MCP", async () => {
  const store: IdentityAuthorityRepo = { findAuthority: vi.fn().mockResolvedValue({ role: ROLES_ENUM.ADMIN, bannedAt: null }) };
  const principal = credential(["admin:write"]);
  const currentPrincipal = vi.fn(() => {
    throw new Error("MCP has not entered ambient dispatch");
  });
  const identity = createAdminIdentity({ store, currentPrincipal });
  expect(await identity.assertAnyPrincipal({ principal })).toBe(principal);
  await expect(identity.assertPrincipal({ principal, scope: "admin:read" })).rejects.toMatchObject({ code: "FORBIDDEN", message: "This credential is missing the required scope: admin:read." });
  expect(currentPrincipal).not.toHaveBeenCalled();
  await expect(identity.assertAnyPrincipal({ principal: credential([]) })).rejects.toMatchObject({ code: "FORBIDDEN", message: expect.stringContaining("one of") });
});

test("independent identities do not share stores and an unreadable live role never falls back to the snapshot", async () => {
  const principal = credential(["admin:read"]);
  const first = createAdminIdentity({ store: { findAuthority: async () => ({ role: ROLES_ENUM.ADMIN, bannedAt: null }) }, currentPrincipal: () => principal });
  const unavailable = new Error("authority read unavailable");
  const second = createAdminIdentity({ store: { findAuthority: async () => {
    throw unavailable;
  } }, currentPrincipal: () => principal });
  await expect(first.isLiveAdmin({ userId: principal.userId })).resolves.toBe(true);
  await expect(second.assertPrincipal({ scope: "admin:read" })).rejects.toBe(unavailable);
  await expect(first.assertPrincipal({ scope: "admin:read" })).resolves.toBe(principal);
});

function credential(scopes: ApiPrincipal["scopes"]): ApiPrincipal {
  return { kind: "api-key", keyId: "key", userId: "staff", audience: { type: "personal" }, scopes,
    user: { role: ROLES_ENUM.ADMIN } as ApiPrincipal["user"], teams: [] };
}
