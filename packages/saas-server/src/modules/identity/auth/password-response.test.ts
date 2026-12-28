/** @aiPurpose Pin installed password/session failures and keep optional workflow errors out of their feedback. */
import { expect, test, vi } from "vitest";
import { assertPasswordAuthResponse } from "./password-response";

vi.mock("server-only", () => ({}));

test.each([
  ["INVALID_EMAIL_OR_PASSWORD", "NOT_AUTHORIZED", "Client.Auth.SignIn.errorInvalidCredentials"],
  ["INVALID_PASSWORD", "NOT_AUTHORIZED", "Client.Auth.SignIn.errorInvalidCredentials"],
  ["USER_NOT_FOUND", "NOT_AUTHORIZED", "Client.Auth.SignIn.errorInvalidCredentials"],
  ["EMAIL_NOT_VERIFIED", "FORBIDDEN", "Client.Auth.SignIn.errorEmailNotVerified"],
  ["ACCOUNT_BANNED", "FORBIDDEN", "Client.Auth.SignIn.errorAccountSuspended"],
  ["USER_BANNED", "FORBIDDEN", "Client.Auth.SignIn.errorAccountSuspended"],
])("maps %s without leaking native detail", async (nativeCode, code, messageKey) => {
  await expect(assertPasswordAuthResponse({ response: Response.json({ code: nativeCode, message: "private native detail" }, { status: 403 }) }))
    .rejects.toMatchObject({ code, messageKey });
});

test.each(["TOKEN_EXPIRED", "USER_ALREADY_EXISTS", "CAPTCHA_REQUIRED", "constructor", "__proto__"])("does not invent installed feedback for %s", async (code) => {
  await expect(assertPasswordAuthResponse({ response: Response.json({ code }, { status: 400 }) }))
    .rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", messageKey: "Client.Errors.unexpected" });
});

test("preserves success bodies and handles non-JSON throttles", async () => {
  const response = Response.json({ status: true });
  await assertPasswordAuthResponse({ response });
  expect(await response.json()).toEqual({ status: true });
  await expect(assertPasswordAuthResponse({ response: new Response("throttled", { status: 429 }) }))
    .rejects.toMatchObject({ code: "RATE_LIMITED", messageKey: "Client.Errors.tooManyRequests" });
});
