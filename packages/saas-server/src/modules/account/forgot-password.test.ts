/** @aiPurpose Keep recovery CAPTCHA and enumeration-safe results in the shared native service. */
import { beforeEach, expect, test, vi } from "vitest";

const runtime = vi.hoisted(() => ({ request: vi.fn(), enabled: vi.fn(), captcha: vi.fn() }));
vi.mock("server-only", () => ({}));
const { createForgotPassword } = await import("./forgot-password");
const forgotPassword = createForgotPassword({
  auth: { requestPasswordReset: runtime.request, resetPassword: vi.fn(), verifyEmail: vi.fn() },
  captcha: { isEnabled: runtime.enabled, validate: runtime.captcha },
});

beforeEach(() => {
  vi.clearAllMocks();
  runtime.enabled.mockResolvedValue(false);
  runtime.captcha.mockResolvedValue(true);
  runtime.request.mockResolvedValue(Response.json({ status: true }));
});

test.each(["known@example.com", "missing@example.com"])("returns the same recovery result for %s", async (email) => {
  const headers = new Headers({ "accept-language": "es" });
  await expect(forgotPassword({ input: { email }, getRequestHeaders: async () => headers })).resolves.toEqual({ success: true });
  expect(runtime.request).toHaveBeenCalledWith({ body: { email }, headers, asResponse: true });
});

test.each([undefined, "invalid"])("validates CAPTCHA before requesting native mail", async (captchaToken) => {
  runtime.enabled.mockResolvedValue(true);
  runtime.captcha.mockResolvedValue(false);
  await expect(forgotPassword({ input: { email: "user@example.com", captchaToken } })).rejects.toMatchObject({ code: "INPUT_PARSE_ERROR" });
  expect(runtime.request).not.toHaveBeenCalled();
});

test("does not report success when native recovery fails", async () => {
  runtime.request.mockResolvedValue(new Response("internal detail", { status: 500 }));
  await expect(forgotPassword({ input: { email: "user@example.com" } })).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", messageKey: "Client.Errors.unexpected" });
});
