/** @aiPurpose Own native authentication, authoritative sessions and application admission policies. */
import "server-only";

import { passkey } from "@better-auth/passkey";
import { tryGetCurrentAuthEndpointContext } from "@better-auth/core/context";
import { betterAuth, type Auth, type BetterAuthOptions } from "better-auth";
import type { AuthServerDependencies } from "@xsaas/saas-server/composition/identity/auth-contracts.ts";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { SITE_URL, SITE_NAME, MAX_SESSIONS_PER_USER, SESSION_COOKIE_NAME, AUTH_SESSION_PRESENT_COOKIE_NAME, EMAIL_VERIFICATION_TOKEN_EXPIRATION_SECONDS, PASSWORD_RESET_TOKEN_EXPIRATION_SECONDS, NAME_MIN_LENGTH, NAME_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from "@xsaas/saas-server/modules/identity/policy/password.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES, isEnabledLocale } from "@xsaas/app/config/i18n/config.ts";
import { RATE_LIMITS, RateLimitError } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { isValidatedAuthAction } from "@xsaas/saas-server/modules/identity/auth/action-context.ts";
import { createAuthDatabase, createAuthRuntimeRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";
import { AUTH_USER_FIELDS, AUTH_VERIFICATION_STORAGE, requireAuthSecret } from "./native-settings";
import { getPasswordSignInRateLimitKey } from "@xsaas/saas-server/modules/identity/auth/rate-limit.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";

const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const PASSKEY_LIMIT = 5;
const CAPTCHA_TOKEN_MAX_LENGTH = 4096;
const AUTH_NAME_MAX_LENGTH = NAME_MAX_LENGTH * 2 + 1;
const PASSWORD_SESSION_PATHS = ["/sign-in/email", "/sign-out", "/get-session"];

/** Create per request; never retain a D1 request session in the Worker isolate. */
export function createAuthServer(dependencies: AuthServerDependencies): Auth<ReturnType<typeof createAuthOptions>> {
  return betterAuth(createAuthOptions(dependencies));
}

export type AuthServer = Auth<ReturnType<typeof createAuthOptions>>;

function createAuthOptions(dependencies: AuthServerDependencies) {
  const { db, config, passwords, throttles, now, newRequestKey, stripeWebhookPlugin, trustedOrigins = [SITE_URL] } = dependencies;
  const full = dependencies.mode === "full" ? dependencies : null;
  const repo = createAuthRuntimeRepo({ db });
  const secret = requireAuthSecret(config.auth.secret);
  const oidc = full ? config.auth.oidc : undefined;
  const database = full ? createAuthDatabase({ db, now, promotion: full.promotion, readPasskeyDeletion: () => {
      const context = tryGetCurrentAuthEndpointContext();
      return { active: context?.path === "/passkey/delete-passkey", userId: context?.context.session?.user.id };
    }, availableProviderIds: async () => (await full.providers()).map((provider) => provider.id), registration: async () => {
      const context = tryGetCurrentAuthEndpointContext();
      const body = context?.body as Record<string, unknown> | undefined;
      const provider = context?.params?.id;
      const method = provider === "google" || provider === "github" ? provider : provider ? "oidc" : "password";
      return { method, candidate: await full.readReferralCandidate?.({ headers: context?.headers,
        explicitCode: typeof body?.referralCode === "string" ? body.referralCode : undefined }) ?? null };
    } }) : createAuthDatabase({ db, now });
  return {
    appName: SITE_NAME,
    baseURL: SITE_URL,
    basePath: "/api/auth",
    secret,
    trustedOrigins: [...trustedOrigins],
    database,
    advanced: {
      database: { generateId: false, joins: true },
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      cookies: { session_token: { name: SESSION_COOKIE_NAME } },
    },
    rateLimit: { enabled: false },
    emailAndPassword: {
      enabled: true,
      disableSignUp: !full,
      requireEmailVerification: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: PASSWORD_RESET_TOKEN_EXPIRATION_SECONDS,
      password: {
        hash: (password) => passwords.hashPassword({ password }),
        verify: async ({ hash, password }) => (await passwords.verifyPassword({ storedHash: hash, passwordAttempt: password })).isValid,
      },
      ...(full ? { sendResetPassword: async ({ user, token }: { user: { id: string; email: string; name: string }; token: string }) => {
        const delivery = await prepareAccountEmail({ user, expiresInSeconds: PASSWORD_RESET_TOKEN_EXPIRATION_SECONDS });
        if (delivery) {
          await full.email.sendPasswordResetEmail({ ...delivery, resetToken: token });
        }
      } } : {}),
    },
    emailVerification: {
      sendOnSignUp: Boolean(full),
      autoSignInAfterVerification: true,
      expiresIn: EMAIL_VERIFICATION_TOKEN_EXPIRATION_SECONDS,
      beforeEmailVerification: async (user) => {
        const row = await repo.findUser({ userId: user.id });
        if (!row || row.bannedAt) {
          throw new APIError("FORBIDDEN", { code: "ACCOUNT_BANNED", message: "Account suspended" });
        }
      },
      ...(full ? { sendVerificationEmail: async ({ user, token }: { user: { id: string; email: string; name: string }; token: string }) => {
        const delivery = await prepareAccountEmail({ user, expiresInSeconds: EMAIL_VERIFICATION_TOKEN_EXPIRATION_SECONDS });
        if (delivery) {
          await full.email.sendVerificationEmail({ ...delivery, verificationToken: token });
        }
      } } : {}),
    },
    socialProviders: {
      ...(full && config.features.googleLogin.configured ? { google: { clientId: config.google.clientId!, clientSecret: config.google.clientSecret! } } : {}),
      ...(full && config.github.clientId && config.github.clientSecret ? { github: { clientId: config.github.clientId, clientSecret: config.github.clientSecret } } : {}),
    },
    account: { encryptOAuthTokens: true, accountLinking: { enabled: true, disableImplicitLinking: true, allowDifferentEmails: false } },
    verification: AUTH_VERIFICATION_STORAGE,
    user: {
      fields: AUTH_USER_FIELDS,
      additionalFields: {
        firstName: { type: "string", required: false, validator: { input: z.string().trim().min(NAME_MIN_LENGTH).max(NAME_MAX_LENGTH) } },
        lastName: { type: "string", required: false, validator: { input: z.string().trim().min(NAME_MIN_LENGTH).max(NAME_MAX_LENGTH) } },
        preferredLocale: { type: "string", required: false, validator: { input: z.enum(ENABLED_LOCALES) } },
        role: { type: "string", required: false, input: false, defaultValue: "user" },
        bannedAt: { type: "date", required: false, input: false },
        emailVerifiedAt: { type: "date", required: false, input: false },
        signUpIpAddress: { type: "string", required: false, input: false, returned: false },
      },
    },
    session: {
      expiresIn: SESSION_TTL_SECONDS,
      cookieCache: { enabled: false },
      additionalFields: { selectedTeam: { type: "string", required: false, input: false } },
    },
    plugins: [
      ...(stripeWebhookPlugin ? [stripeWebhookPlugin] : []),
      ...(full ? [passkey({ rpID: new URL(SITE_URL).hostname, rpName: SITE_NAME, origin: [...trustedOrigins] })] : []),
      ...(oidc ? [genericOAuth({ config: [{ providerId: oidc.providerId, discoveryUrl: oidc.discoveryUrl, clientId: oidc.clientId, clientSecret: oidc.clientSecret, scopes: [...oidc.scopes], pkce: true }] })] : []),
    ],
    databaseHooks: {
      ...(full ? { user: {
        create: {
          before: async (user, context) => {
            const admittedEmailRequest = context?.request && context.path === "/sign-up/email";
            if (!isValidatedAuthAction() && !admittedEmailRequest && await full.registrationPolicy.isEmailBlocked(user.email)) {
              throw new APIError("FORBIDDEN", { code: "EMAIL_BLOCKED", message: "Registration unavailable" });
            }
            const body = context?.body as Record<string, unknown> | undefined;
            const { firstName, lastName } = registrationNames({ name: user.name, body });
            return { data: { ...user, firstName, lastName, emailVerifiedAt: user.emailVerified ? now() : null,
              preferredLocale: typeof body?.preferredLocale === "string" && isEnabledLocale(body.preferredLocale) ? body.preferredLocale : DEFAULT_LOCALE,
              signUpIpAddress: context?.headers?.get("cf-connecting-ip") ?? null } };
          },
          after: async (user, context) => {
            await full.analytics?.recordAuthUserCreated({ userId: user.id, context });
            if (user.emailVerified) {
              await Promise.all([
                full.promotion?.recordEmailVerified({ userId: user.id }),
                full.analytics?.recordAuthUserVerified({ userId: user.id, context }),
              ]);
            }
          },
        },
        update: { after: async (user, context) => {
          if (user.emailVerified) {
            await Promise.all([
              full.promotion?.recordEmailVerified({ userId: user.id }),
              full.analytics?.recordAuthUserVerified({ userId: user.id, context }),
            ]);
          }
        } },
      } } : {}),
      session: {
        create: {
          before: async (session) => {
            const user = await repo.findUser({ userId: session.userId });
            if (!user || user.bannedAt) {
              throw new APIError("FORBIDDEN", { code: "ACCOUNT_BANNED", message: "Account suspended" });
            }
            if (!user.emailVerified) {
              throw new APIError("FORBIDDEN", { code: "EMAIL_NOT_VERIFIED", message: "Verify your email first" });
            }
          },
          after: async (session) => {
            await repo.evictOldSessions({ userId: session.userId, limit: MAX_SESSIONS_PER_USER });
          },
        },
      },
    },
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        if (stripeWebhookPlugin && ctx.path === stripeWebhookPlugin.endpoints.stripeWebhook.path) {
          return;
        }
        await full?.analytics?.recordNativeAuthLogin({ context: ctx });
        if (!isValidatedAuthAction() && ctx.path === "/sign-in/email" && ctx.context.newSession && typeof ctx.body?.email === "string") {
          await throttles.reset({
            key: await getPasswordSignInRateLimitKey(ctx.body.email),
            identifier: RATE_LIMITS.SIGN_IN_ACCOUNT.identifier,
            windowInSeconds: RATE_LIMITS.SIGN_IN_ACCOUNT.windowInSeconds,
          }).catch(() => console.error("Failed to clear the successful password sign-in throttle"));
        }
        if (ctx.context.newSession || ctx.path === "/sign-out") {
          ctx.setCookie(AUTH_SESSION_PRESENT_COOKIE_NAME, ctx.path === "/sign-out" ? "" : "1", {
            path: "/", httpOnly: false, sameSite: "lax", secure: SITE_URL.startsWith("https:"),
            maxAge: ctx.path === "/sign-out" ? 0 : SESSION_TTL_SECONDS,
          });
        }
      }),
      before: createAuthMiddleware(async (ctx) => {
        // Better Auth dispatches both handler and api calls through this native hook.
        if (!full && !PASSWORD_SESSION_PATHS.includes(ctx.path)) {
          throw new APIError("NOT_FOUND", { code: "AUTH_CAPABILITY_UNAVAILABLE", message: "Authentication capability unavailable" });
        }
        // Stripe deliveries use the native plugin's signature boundary, independent of user admission.
        if (stripeWebhookPlugin && ctx.path === stripeWebhookPlugin.endpoints.stripeWebhook.path) {
          return;
        }
        const body = ctx.body as Record<string, unknown> | undefined;
        const session = await readSessionForAdmission(ctx);
        await assertSessionNotBanned({ session, internalAdapter: ctx.context.internalAdapter });
        const provider = ctx.params?.id ?? (typeof body?.provider === "string" ? body.provider : undefined);
        await assertEnabledAuthProvider({ path: ctx.path, provider });
        await assertResetPasswordAccount({ path: ctx.path, token: body?.token, internalAdapter: ctx.context.internalAdapter });
        await assertPasskeyRegistration({ path: ctx.path, user: session?.user });
        if (!isValidatedAuthAction() && (ctx.request || (!full && ctx.path === "/sign-in/email"))) {
          await enforceHttpAdmission({ path: ctx.path, headers: ctx.headers, body, authenticated: Boolean(session) });
        }
      }),
    },
  } satisfies BetterAuthOptions;

  async function prepareAccountEmail({ user, expiresInSeconds }: {
    user: { id: string; email: string; name: string };
    expiresInSeconds: number;
  }) {
    const row = await repo.findUser({ userId: user.id });
    if (!row || row.bannedAt) {
      return null;
    }
    const requestedAt = now();
    return {
      email: user.email, username: row.firstName ?? user.name,
      locale: isEnabledLocale(row.preferredLocale) ? row.preferredLocale : DEFAULT_LOCALE,
      operation: { source: { kind: "account" as const, id: user.id }, requestKey: newRequestKey(), requestedAt: requestedAt.toISOString() },
      contentExpiresAt: new Date(requestedAt.getTime() + expiresInSeconds * 1000).toISOString(),
    };
  }

  async function readSessionForAdmission(ctx: Parameters<typeof getSessionFromCtx>[0]) {
    if (!ctx.headers?.has("cookie")) {
      return null;
    }
    if (ctx.path !== "/get-session") {
      return getSessionFromCtx(ctx, { disableCookieCache: true });
    }
    // Native signed-cookie verification and raw lookup preserve ban admission before throttling.
    // Only the handler runs expiry cleanup/renewal; the endpoint-local adapter shares this read.
    const token = await ctx.getSignedCookie(ctx.context.authCookies.sessionToken.name, ctx.context.secret);
    const adapter = ctx.context.internalAdapter;
    const lookup = token ? adapter.findSession(token) : Promise.resolve(null);
    const session = await lookup;
    ctx.context.internalAdapter = { ...adapter,
      findSession: (candidate) => candidate === token ? lookup : adapter.findSession(candidate),
    };
    return session;
  }

  async function assertSessionNotBanned({ session, internalAdapter }: {
    session: Awaited<ReturnType<typeof getSessionFromCtx>>;
    internalAdapter: Parameters<typeof getSessionFromCtx>[0]["context"]["internalAdapter"];
  }): Promise<void> {
    if (session?.user.bannedAt) {
      await internalAdapter.deleteUserSessions(session.user.id);
      throw new APIError("FORBIDDEN", { code: "ACCOUNT_BANNED", message: "Account suspended" });
    }
  }

  async function assertEnabledAuthProvider({ path, provider }: { path: string; provider: string | undefined }): Promise<void> {
    if (provider && (path.startsWith("/callback/") || path === "/sign-in/social" || path === "/link-social")) {
      if (!full || !(await full.providers()).some((entry) => entry.id === provider)) {
        throw new APIError("FORBIDDEN", { code: "PROVIDER_DISABLED", message: "Provider unavailable" });
      }
    }
  }

  async function assertResetPasswordAccount({ path, token, internalAdapter }: {
    path: string;
    token: unknown;
    internalAdapter: Parameters<typeof getSessionFromCtx>[0]["context"]["internalAdapter"];
  }): Promise<void> {
    if (path !== "/reset-password" || typeof token !== "string") {
      return;
    }
    const verification = await internalAdapter.findVerificationValue(`reset-password:${token}`);
    if (verification) {
      const user = await repo.findUser({ userId: verification.value });
      if (user?.bannedAt) {
        throw new APIError("FORBIDDEN", { code: "ACCOUNT_BANNED", message: "Account suspended" });
      }
    }
  }

  async function assertPasskeyRegistration({ path, user }: { path: string; user: { id: string; emailVerified: boolean } | undefined }): Promise<void> {
    if (path !== "/passkey/generate-register-options" && path !== "/passkey/verify-registration") {
      return;
    }
    if (!user?.emailVerified) {
      throw new APIError("FORBIDDEN", { code: "EMAIL_NOT_VERIFIED", message: "Verify your email first" });
    }
    const count = await repo.countPasskeys({ userId: user.id });
    if (count >= PASSKEY_LIMIT) {
      throw new APIError("FORBIDDEN", { code: "PASSKEY_LIMIT_REACHED", message: "Passkey limit reached" });
    }
  }

  async function enforceHttpAdmission({ path, headers, body, authenticated }: HttpAdmissionInput): Promise<void> {
    try {
      await throttles.consume({ ...authRateLimit(path), clientIp: headers?.get("cf-connecting-ip") ?? null });
      if (path === "/sign-in/email" && typeof body?.email === "string") {
        await throttles.consume({ ...RATE_LIMITS.SIGN_IN_ACCOUNT, userIdentifier: await getPasswordSignInRateLimitKey(body.email) });
      }
    } catch (error) {
      if (!(error instanceof RateLimitError)) {
        throw error;
      }
      throw new APIError("TOO_MANY_REQUESTS", { code: "RATE_LIMITED", message: "Too many requests" });
    }
    if (["/sign-up/email", "/request-password-reset", "/send-verification-email"].includes(path) && !authenticated) {
      const token = typeof body?.captchaToken === "string" ? body.captchaToken : "";
      if (token.length > CAPTCHA_TOKEN_MAX_LENGTH || !full || !await full.validateCaptcha(token)) {
        throw new APIError("BAD_REQUEST", { code: "INVALID_CAPTCHA", message: "Invalid CAPTCHA" });
      }
    }
    if (path === "/sign-up/email" && typeof body?.email === "string" && full && await full.registrationPolicy.isEmailBlocked(body.email)) {
      throw new APIError("FORBIDDEN", { code: "EMAIL_BLOCKED", message: "Registration unavailable" });
    }
  }
}

function registrationNames({ name, body }: { name: string; body: Record<string, unknown> | undefined }) {
  const names = name.trim().split(/\s+/);
  const firstName = typeof body?.firstName === "string" ? body.firstName.trim() : names[0];
  const lastName = typeof body?.lastName === "string" ? body.lastName.trim() : names.slice(1).join(" ");
  if (name.length > AUTH_NAME_MAX_LENGTH || (firstName?.length ?? 0) > NAME_MAX_LENGTH || lastName.length > NAME_MAX_LENGTH) {
    throw new APIError("BAD_REQUEST", { code: "INVALID_NAME", message: "Invalid name" });
  }
  return { firstName, lastName };
}

function authRateLimit(path: string) {
  switch (path) {
    case "/sign-up/email": return RATE_LIMITS.SIGN_UP;
    case "/request-password-reset": return RATE_LIMITS.FORGOT_PASSWORD;
    case "/send-verification-email": return RATE_LIMITS.EMAIL;
    case "/reset-password": return RATE_LIMITS.RESET_PASSWORD;
    case "/sign-out": return RATE_LIMITS.SIGN_OUT;
    case "/get-session": return RATE_LIMITS.GET_SESSION_API;
    case "/sign-in/email":
    case "/sign-in/social":
    case "/passkey/generate-authenticate-options":
    case "/passkey/verify-authentication": return RATE_LIMITS.SIGN_IN;
    default: return path.startsWith("/callback/") ? RATE_LIMITS.SIGN_IN : RATE_LIMITS.SETTINGS;
  }
}

interface HttpAdmissionInput {
  path: string;
  headers?: Headers;
  body?: Record<string, unknown>;
  authenticated: boolean;
}
