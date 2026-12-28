/** @aiPurpose Verify native proof responses and cookies use trusted transport ports. */
import { beforeEach, expect, test, vi } from "vitest";
import { APIError } from "better-auth/api";

const nativeVerify = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
const { createVerifyEmail } = await import("./verify-email");
const verifyEmail = createVerifyEmail({ auth: { verifyEmail: nativeVerify } });

beforeEach(() => {
  vi.clearAllMocks();
  nativeVerify.mockResolvedValue(Response.json({ status: true }));
});

test("passes opaque proof and trusted headers to native auth and delivers its response headers", async () => {
  const headers = new Headers({ cookie: "existing=value" });
  const response = Response.json({ status: true, user: { id: "private-id" } }, { headers: { "set-cookie": "native-session=test; HttpOnly; Path=/" } });
  nativeVerify.mockResolvedValue(response);
  const applyResponseHeaders = vi.fn(async () => {});
  await expect(verifyEmail({ token: "proof+with/slash?=", getRequestHeaders: async () => headers, applyResponseHeaders })).resolves.toEqual({ success: true });
  expect(nativeVerify).toHaveBeenCalledWith({ query: { token: "proof+with/slash?=" }, headers, asResponse: true });
  expect(applyResponseHeaders).toHaveBeenCalledWith(response.headers);
});

test("requires a cookie-capable transport before changing verification state", async () => {
  await expect(verifyEmail({ token: "proof" })).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  expect(nativeVerify).not.toHaveBeenCalled();
});

test("maps native proof errors without exposing provider text", async () => {
  nativeVerify.mockResolvedValue(Response.json({ code: "INVALID_TOKEN", message: "private detail" }, { status: 401 }));
  await expect(verifyEmail({ token: "proof", getRequestHeaders: async () => new Headers(), applyResponseHeaders: async () => {} })).rejects.toMatchObject({ code: "NOT_FOUND", messageKey: "Client.Auth.VerifyEmail.errorTokenNotFound" });
});

test("maps native hook exceptions through the same response boundary", async () => {
  nativeVerify.mockRejectedValue(new APIError("FORBIDDEN", { code: "ACCOUNT_BANNED", message: "Account suspended" }));
  await expect(verifyEmail({ token: "proof", getRequestHeaders: async () => new Headers(), applyResponseHeaders: async () => {} })).rejects.toMatchObject({ code: "FORBIDDEN", messageKey: "Client.Auth.SignIn.errorAccountSuspended" });
});

test("applies native response headers before mapping a refusal", async () => {
  const response = Response.json({ code: "INVALID_TOKEN" }, { status: 401, headers: { "set-cookie": "native=value; Path=/" } });
  nativeVerify.mockResolvedValue(response);
  const applyResponseHeaders = vi.fn(async () => {});
  await expect(verifyEmail({ token: "proof", getRequestHeaders: async () => new Headers(), applyResponseHeaders })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(applyResponseHeaders).toHaveBeenCalledWith(response.headers);
});
