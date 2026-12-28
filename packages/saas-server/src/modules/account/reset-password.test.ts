/** @aiPurpose Verify requestless password reset delegates credential and proof ownership to native auth. */
import { beforeEach, expect, test, vi } from "vitest";
import { APIError } from "better-auth/api";

const nativeReset = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
const { createAccountRecovery } = await import("./reset-password");
const { resetPassword } = createAccountRecovery({
  auth: { resetPassword: nativeReset, requestPasswordReset: vi.fn(), verifyEmail: vi.fn() },
  captcha: { isEnabled: vi.fn(), validate: vi.fn() },
});

beforeEach(() => {
  vi.clearAllMocks();
  nativeReset.mockResolvedValue(Response.json({ status: true }));
});

test("uses native API without App Router headers and requests a response for error mapping", async () => {
  await expect(resetPassword({ token: "opaque-proof", password: "new-password" })).resolves.toEqual({ success: true });
  expect(nativeReset).toHaveBeenCalledWith({ body: { token: "opaque-proof", newPassword: "new-password" }, asResponse: true });
});

test.each([
  ["INVALID_TOKEN", "NOT_FOUND", "Client.Auth.ResetPassword.errorInvalidToken"],
  ["TOKEN_EXPIRED", "PRECONDITION_FAILED", "Client.Auth.ResetPassword.errorTokenExpired"],
  ["ACCOUNT_BANNED", "FORBIDDEN", "Client.Auth.SignIn.errorAccountSuspended"],
])("maps native reset refusal %s", async (code, applicationCode, messageKey) => {
  nativeReset.mockResolvedValue(Response.json({ code }, { status: 400 }));
  await expect(resetPassword({ token: "proof", password: "new-password" })).rejects.toMatchObject({ code: applicationCode, messageKey });
});

test("maps native before-hook exceptions even when asResponse was requested", async () => {
  nativeReset.mockRejectedValue(new APIError("FORBIDDEN", { code: "ACCOUNT_BANNED", message: "Account suspended" }));
  await expect(resetPassword({ token: "proof", password: "new-password" })).rejects.toMatchObject({
    code: "FORBIDDEN", messageKey: "Client.Auth.SignIn.errorAccountSuspended",
  });
});
