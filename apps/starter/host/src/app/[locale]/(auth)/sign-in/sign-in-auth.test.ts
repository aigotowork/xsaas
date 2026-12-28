/** @aiPurpose Verify native password sign-in, updated-cookie session reads and account throttling. */
import { beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";

const runtime = vi.hoisted(() => ({
  call: vi.fn(),
  session: vi.fn(),
  login: vi.fn(),
  rate: vi.fn(async (action: () => Promise<unknown>, __config: unknown) => action()),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", () => ({
  RATE_LIMITS: { SIGN_IN: { identifier: "sign-in" }, SIGN_IN_ACCOUNT: { identifier: "sign-in-account" } },
  withRateLimit: runtime.rate,
}));

const native = { authActions: { call: runtime.call }, auth: { getSession: runtime.session }, readSessionHeaders: async () => new Headers({ cookie: "better-auth.session_token=new-session", origin: "https://example.com" }) };

const { signInWithPassword } = await import("@xsaas/app/host/src/app/[locale]/(auth)/sign-in/sign-in-auth.ts");

beforeEach(() => {
  vi.clearAllMocks();
  runtime.call.mockResolvedValue(Response.json({ token: "native-token" }));
  runtime.session.mockResolvedValue({ user: { id: "user", preferredLocale: DEFAULT_LOCALE } });
});

test("reads the native session with newly written cookies and returns its stored locale", async () => {
  await expect(signInWithPassword({ ...native, accountWorkspace: { recordLogin: runtime.login }, email: " User@Example.com ", password: "password" })).resolves.toEqual({
    success: true, preferredLocale: DEFAULT_LOCALE,
  });
  expect(runtime.call).toHaveBeenCalledWith({ path: "/sign-in/email", body: { email: "user@example.com", password: "password" } });
  const sessionHeaders = runtime.session.mock.calls[0][0].headers as Headers;
  expect(sessionHeaders.get("cookie")).toBe("better-auth.session_token=new-session");
  expect(sessionHeaders.get("origin")).toBe("https://example.com");
  expect(runtime.login).toHaveBeenCalledWith({ method: "password", userId: "user", analytics: undefined });
  expect(runtime.rate).toHaveBeenCalledWith(expect.any(Function), expect.objectContaining({
    identifier: "sign-in-account", userIdentifier: expect.stringMatching(/^account:/), resetOnSuccess: true,
  }));
});

test("uses the same account throttle for equivalent email spellings", async () => {
  await signInWithPassword({ ...native, accountWorkspace: { recordLogin: runtime.login }, email: " User@Example.com ", password: "password" });
  await signInWithPassword({ ...native, accountWorkspace: { recordLogin: runtime.login }, email: "user@example.com", password: "password" });
  expect(runtime.rate.mock.calls[1][1]).toEqual(runtime.rate.mock.calls[3][1]);
});

test.each([
  ["INVALID_EMAIL_OR_PASSWORD", "NOT_AUTHORIZED", "Client.Auth.SignIn.errorInvalidCredentials"],
  ["EMAIL_NOT_VERIFIED", "FORBIDDEN", "Client.Auth.SignIn.errorEmailNotVerified"],
  ["ACCOUNT_BANNED", "FORBIDDEN", "Client.Auth.SignIn.errorAccountSuspended"],
])("preserves native refusal %s without reading a session", async (code, applicationCode, messageKey) => {
  runtime.call.mockResolvedValue(Response.json({ code }, { status: 403 }));
  await expect(signInWithPassword({ ...native, accountWorkspace: { recordLogin: runtime.login }, email: "user@example.com", password: "password" })).rejects.toMatchObject({ code: applicationCode, messageKey });
  expect(runtime.session).not.toHaveBeenCalled();
  expect(runtime.login).not.toHaveBeenCalled();
});

test("does not claim success when the native mutation has no live session", async () => {
  runtime.session.mockResolvedValue(null);
  await expect(signInWithPassword({ ...native, accountWorkspace: { recordLogin: runtime.login }, email: "user@example.com", password: "password" })).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  expect(runtime.login).not.toHaveBeenCalled();
});

test("drops a locale preference that the deployment does not serve", async () => {
  runtime.session.mockResolvedValue({ user: { id: "user", preferredLocale: "not-a-locale" } });
  await expect(signInWithPassword({ ...native, accountWorkspace: { recordLogin: runtime.login }, email: "user@example.com", password: "password" })).resolves.toEqual({ success: true, preferredLocale: null });
});
