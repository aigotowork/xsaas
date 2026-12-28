/** @aiPurpose Verify the native browser binding admits requests before calling its required capability. */
import { call } from "@orpc/server";
import { expect, test, vi } from "vitest";
import type { NativeIdentityAdministration } from "@xsaas/saas-server/modules/account/administration/native-identity/contracts.ts";
import { adminIdentityRouter } from "./admin-identity";

vi.mock("server-only", () => ({}));

test("a request without admitted administration cannot dispatch native session reads", async () => {
  const fixture = contextFixture();
  fixture.operation.authorize.mockRejectedValue(new Error("administration required"));
  await expect(call(adminIdentityRouter.listAdminUserSessions, { userId: "owner", page: 1 }, { context: fixture })).rejects.toThrow("administration required");
  expect(fixture.nativeIdentity.listSessions).not.toHaveBeenCalled();
});

test("the binding delegates owner and row identifiers without inventing an authentication token", async () => {
  const fixture = contextFixture();
  fixture.nativeIdentity.revokeSession.mockResolvedValue({ revoked: false });
  const input = { userId: "owner", sessionId: "native-row" };
  expect(await call(adminIdentityRouter.revokeAdminUserSession, input, { context: fixture })).toEqual({ revoked: false });
  expect(fixture.operation.authorize).toHaveBeenCalledOnce();
  expect(fixture.nativeIdentity.revokeSession).toHaveBeenCalledExactlyOnceWith(input);
});

function contextFixture() {
  return {
    operation: {
      authorize: vi.fn(async () => null), getLocale: async () => "en" as const,
      getAnalyticsAttribution: async () => ({ sourceSurface: "system" as const, contextId: null }),
    },
    nativeIdentity: {
      getAuthenticationMethods: vi.fn<NativeIdentityAdministration["getAuthenticationMethods"]>(),
      listSessions: vi.fn<NativeIdentityAdministration["listSessions"]>(),
      revokeSession: vi.fn<NativeIdentityAdministration["revokeSession"]>(),
      getDiagnostics: vi.fn<NativeIdentityAdministration["getDiagnostics"]>(),
    },
  };
}
