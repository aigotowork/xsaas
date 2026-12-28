/** @aiPurpose Verify password registration guards, native fields and verification-required handoff. */
import { beforeEach, expect, test, vi } from "vitest";
import { call } from "@orpc/server";
import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { createApplicationTeamService } from "@xsaas/saas-server/composition/teams/index.ts";
import { createApplicationAnalytics } from "@xsaas/saas-server/composition/analytics/index.ts";
import type { SignUpSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/signup.schema.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";

const runtime = vi.hoisted(() => ({ call: vi.fn(), captchaEnabled: vi.fn(), captcha: vi.fn(), blocked: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/modules/identity/auth/password-sign-in.ts", () => ({ signInWithPassword: vi.fn() }));
vi.mock("@xsaas/saas-server/composition/identity/auth.ts", () => ({ createApplicationAuth: () => ({ api: { getSession: vi.fn() } }) }));
vi.mock("@xsaas/saas-server/composition/teams/index.ts", () => ({ createApplicationTeamService: () => ({ acceptTeamInvitationByToken: vi.fn() }) }));
vi.mock("@xsaas/saas-server/composition/analytics/index.ts", () => ({ createApplicationAnalytics: () => ({
  request: { readAccountWorkspaceAttribution: vi.fn() }, accountWorkspace: { recordLogin: vi.fn() },
}) }));

vi.mock("@xsaas/app/config/flags.ts", () => ({ isTurnstileEnabled: runtime.captchaEnabled }));
vi.mock("@xsaas/saas-cloudflare/runtime/validate-captcha.ts", () => ({ validateTurnstileToken: runtime.captcha }));
vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", () => ({ RATE_LIMITS: { SIGN_UP: {} }, consumeRateLimit: vi.fn() }));

const { identityRouter } = await import("@xsaas/saas-server/runtime/http/browser/operations/identity.ts");
function signUpAction(input: SignUpSchema) {
  return call(identityRouter.signUp, input, { context: {
    auth: createApplicationAuth(),
    authActions: { call: runtime.call },
    registration: { assertEmailNotBlocked: runtime.blocked, isEmailBlocked: vi.fn() },
    teams: createApplicationTeamService(),
    analytics: createApplicationAnalytics(),
    operation: {
      authorize: async () => null,
      getLocale: async () => DEFAULT_LOCALE,
      getAnalyticsAttribution: async () => ({ sourceSurface: "web", contextId: null }),
    },
  } });
}
const INPUT = { email: "new@example.com", firstName: "New", lastName: "User", password: "password123", referralCode: "referral" };

beforeEach(() => {
  vi.clearAllMocks();
  runtime.captchaEnabled.mockResolvedValue(false);
  runtime.captcha.mockResolvedValue(true);
  runtime.blocked.mockResolvedValue(undefined);
  runtime.call.mockResolvedValue(Response.json({ user: { id: "new-user" }, token: null }));
});

test("passes registration data and locale to native signup and waits for verification", async () => {
  await expect(signUpAction(INPUT)).resolves.toEqual({ success: true, verificationRequired: true, preferredLocale: DEFAULT_LOCALE });
  expect(runtime.call).toHaveBeenCalledWith({ path: "/sign-up/email", body: { ...INPUT, name: "New User", preferredLocale: DEFAULT_LOCALE } });
  expect(runtime.blocked).toHaveBeenCalledWith({ email: INPUT.email });
});

test.each([undefined, "invalid-token"])("rejects missing or invalid CAPTCHA before account creation", async (captchaToken) => {
  runtime.captchaEnabled.mockResolvedValue(true);
  runtime.captcha.mockResolvedValue(false);
  await expect(signUpAction({ ...INPUT, captchaToken })).rejects.toMatchObject({ code: "INPUT_PARSE_ERROR" });
  expect(runtime.blocked).not.toHaveBeenCalled();
  expect(runtime.call).not.toHaveBeenCalled();
});

test("does not create a native account when the registration blocklist refuses it", async () => {
  runtime.blocked.mockRejectedValue(new Error("blocked"));
  await expect(signUpAction(INPUT)).rejects.toThrow("blocked");
  expect(runtime.call).not.toHaveBeenCalled();
});

test("maps native duplicate accounts to the localized signup error", async () => {
  runtime.call.mockResolvedValue(Response.json({ code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" }, { status: 422 }));
  await expect(signUpAction(INPUT)).rejects.toMatchObject({ code: "CONFLICT", messageKey: "Client.Auth.SignUp.errorEmailTaken" });
});
