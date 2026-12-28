/** @aiPurpose Cover anonymous verification recovery and authenticated resend authority. */
import { beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { call } from "@orpc/server";
import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { createApplicationTeamService } from "@xsaas/saas-server/composition/teams/index.ts";
import { createApplicationAnalytics } from "@xsaas/saas-server/composition/analytics/index.ts";
import type { ForgotPasswordInput } from "@xsaas/saas-server/modules/identity/schemas/authentication/forgot-password.schema.ts";

const runtime = vi.hoisted(() => ({ call: vi.fn(), session: vi.fn(), enabled: vi.fn(), captcha: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/modules/identity/auth/password-sign-in.ts", () => ({ signInWithPassword: vi.fn() }));
vi.mock("@xsaas/saas-server/composition/identity/auth.ts", () => ({ createApplicationAuth: () => ({ api: { getSession: vi.fn() } }) }));
vi.mock("@xsaas/saas-server/composition/teams/index.ts", () => ({ createApplicationTeamService: () => ({ acceptTeamInvitationByToken: vi.fn() }) }));
vi.mock("@xsaas/saas-server/composition/analytics/index.ts", () => ({ createApplicationAnalytics: () => ({
  request: { readAccountWorkspaceAttribution: vi.fn() }, accountWorkspace: { recordLogin: vi.fn() },
}) }));

vi.mock("@xsaas/app/config/flags.ts", () => ({ isTurnstileEnabled: runtime.enabled }));
vi.mock("@xsaas/saas-cloudflare/runtime/validate-captcha.ts", () => ({ validateTurnstileToken: runtime.captcha }));
vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", () => ({ RATE_LIMITS: { EMAIL: {} }, consumeRateLimit: vi.fn() }));

const { identityRouter } = await import("@xsaas/saas-server/runtime/http/browser/operations/identity.ts");
function sendVerificationAction(input?: ForgotPasswordInput) {
  return call(identityRouter.sendVerification, input, { context: {
    auth: createApplicationAuth(),
    authActions: { call: runtime.call },
    registration: { assertEmailNotBlocked: vi.fn(), isEmailBlocked: vi.fn() },
    teams: createApplicationTeamService(),
    analytics: createApplicationAnalytics(),
    operation: {
      authorize: async () => null,
      getLocale: async () => DEFAULT_LOCALE,
      getCookieSession: runtime.session,
      getAnalyticsAttribution: async () => ({ sourceSurface: "web", contextId: null }),
    },
  } });
}

beforeEach(() => {
  vi.clearAllMocks();
  runtime.session.mockResolvedValue(null);
  runtime.enabled.mockResolvedValue(false);
  runtime.captcha.mockResolvedValue(true);
  runtime.call.mockResolvedValue(Response.json({ status: true }));
});

test("supports anonymous resend before signup has a session", async () => {
  await expect(sendVerificationAction({ email: "user@example.com" })).resolves.toEqual({ success: true });
  expect(runtime.call).toHaveBeenCalledWith({ path: "/send-verification-email", body: { email: "user@example.com", captchaToken: undefined } });
});

test("requires an email when there is no authenticated account", async () => {
  await expect(sendVerificationAction()).rejects.toMatchObject({ code: "NOT_AUTHORIZED" });
  expect(runtime.call).not.toHaveBeenCalled();
});

test("requires valid CAPTCHA for anonymous resend when enabled", async () => {
  runtime.enabled.mockResolvedValue(true);
  runtime.captcha.mockResolvedValue(false);
  await expect(sendVerificationAction({ email: "user@example.com", captchaToken: "invalid" })).rejects.toMatchObject({ code: "INPUT_PARSE_ERROR" });
  expect(runtime.call).not.toHaveBeenCalled();
});

test("targets the signed-in account instead of an arbitrary submitted email", async () => {
  runtime.session.mockResolvedValue({ user: { email: "owner@example.com", emailVerified: false, bannedAt: null } });
  await expect(sendVerificationAction({ email: "other@example.com" })).resolves.toEqual({ success: true });
  expect(runtime.call).toHaveBeenCalledWith({ path: "/send-verification-email", body: { email: "owner@example.com", captchaToken: undefined } });
});

test.each([
  [{ emailVerified: true, bannedAt: null }, "PRECONDITION_FAILED"],
  [{ emailVerified: false, bannedAt: new Date() }, "FORBIDDEN"],
])("refuses verified or banned sessions before sending email", async (user, code) => {
  runtime.session.mockResolvedValue({ user: { email: "owner@example.com", ...user } });
  await expect(sendVerificationAction()).rejects.toMatchObject({ code });
  expect(runtime.call).not.toHaveBeenCalled();
});
