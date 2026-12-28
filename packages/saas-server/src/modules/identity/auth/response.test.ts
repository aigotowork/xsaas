/** @aiPurpose Pin application error semantics at the native authentication boundary. */
import { expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { assertAuthResponse } = await import("./response");

test("leaves a successful native body available to its caller", async () => {
  const response = Response.json({ status: true });
  await assertAuthResponse({ response });
  expect(await response.json()).toEqual({ status: true });
});

test.each([
  ["INVALID_EMAIL_OR_PASSWORD", "NOT_AUTHORIZED", "Client.Auth.SignIn.errorInvalidCredentials"],
  ["INVALID_PASSWORD", "NOT_AUTHORIZED", "Client.Auth.SignIn.errorInvalidCredentials"],
  ["USER_NOT_FOUND", "NOT_AUTHORIZED", "Client.Auth.SignIn.errorInvalidCredentials"],
  ["EMAIL_NOT_VERIFIED", "FORBIDDEN", "Client.Auth.SignIn.errorEmailNotVerified"],
  ["USER_ALREADY_EXISTS", "CONFLICT", "Client.Auth.SignUp.errorEmailTaken"],
  ["USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", "CONFLICT", "Client.Auth.SignUp.errorEmailTaken"],
  ["ACCOUNT_BANNED", "FORBIDDEN", "Client.Auth.SignIn.errorAccountSuspended"],
  ["USER_BANNED", "FORBIDDEN", "Client.Auth.SignIn.errorAccountSuspended"],
  ["EMAIL_BLOCKED", "FORBIDDEN", "Client.Auth.SignUp.errorEmailNotAllowed"],
  ["CAPTCHA_REQUIRED", "INPUT_PARSE_ERROR", "Client.Auth.Common.errorCaptcha"],
  ["INVALID_CAPTCHA", "INPUT_PARSE_ERROR", "Client.Auth.Common.errorCaptcha"],
  ["EMAIL_ALREADY_VERIFIED", "PRECONDITION_FAILED", "Client.Auth.Common.errorEmailAlreadyVerified"],
])("maps %s without displaying the provider message", async (nativeCode, code, messageKey) => {
  await expect(assertAuthResponse({ response: Response.json({ code: nativeCode, message: "private provider detail" }, { status: 400 }) })).rejects.toMatchObject({ code, messageKey });
});

test("maps a native throttle even when its response is not JSON", async () => {
  await expect(assertAuthResponse({ response: new Response("throttled", { status: 429 }) })).rejects.toMatchObject({ code: "RATE_LIMITED", messageKey: "Client.Errors.tooManyRequests" });
});

test("does not mislabel a native storage failure as an invalid reset token", async () => {
  await expect(assertAuthResponse({ response: new Response("database unavailable", { status: 500 }), invalidTokenMessage: "Client.Auth.ResetPassword.errorInvalidToken" })).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", messageKey: "Client.Errors.unexpected" });
});

test("treats a proof for a deleted account as an invalid token", async () => {
  await expect(assertAuthResponse({
    response: Response.json({ code: "USER_NOT_FOUND" }, { status: 400 }),
    invalidTokenMessage: "Client.Auth.ResetPassword.errorInvalidToken",
  })).rejects.toMatchObject({ code: "NOT_FOUND", messageKey: "Client.Auth.ResetPassword.errorInvalidToken" });
});

test.each([
  ["TOKEN_EXPIRED", undefined, "PRECONDITION_FAILED", "Client.Auth.VerifyEmail.errorTokenNotFound"],
  ["TOKEN_EXPIRED", "Client.Auth.ResetPassword.errorInvalidToken", "PRECONDITION_FAILED", "Client.Auth.ResetPassword.errorTokenExpired"],
  ["TOKEN_EXPIRED", "Client.Auth.VerifyEmail.errorTokenNotFound", "PRECONDITION_FAILED", "Client.Auth.VerifyEmail.errorTokenNotFound"],
  ["INVALID_TOKEN", undefined, "NOT_FOUND", "Client.Auth.VerifyEmail.errorTokenNotFound"],
  ["TOKEN_NOT_FOUND", "Client.Auth.ResetPassword.errorInvalidToken", "NOT_FOUND", "Client.Auth.ResetPassword.errorInvalidToken"],
  ["EMAIL_TOKEN_EXPIRED", undefined, "NOT_FOUND", "Client.Auth.VerifyEmail.errorTokenNotFound"],
] as const)("maps %s with token context %s before the HTTP throttle fallback", async (nativeCode, invalidTokenMessage, code, messageKey) => {
  await expect(assertAuthResponse({ response: Response.json({ code: nativeCode }, { status: 429 }), invalidTokenMessage })).rejects.toMatchObject({ code, messageKey });
});

test.each(["toString", "constructor", "__proto__", "UNKNOWN_NATIVE_FAILURE"])("treats unknown native code %s as a status fallback", async (code) => {
  await expect(assertAuthResponse({ response: Response.json({ code }, { status: 500 }) })).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", messageKey: "Client.Errors.unexpected" });
});

test.each([400, 401, 404])("maps an unknown HTTP %s refusal using the supplied token context", async (status) => {
  await expect(assertAuthResponse({ response: new Response("invalid proof", { status }), invalidTokenMessage: "Client.Auth.ResetPassword.errorInvalidToken" })).rejects.toMatchObject({ code: "NOT_FOUND", messageKey: "Client.Auth.ResetPassword.errorInvalidToken" });
});
