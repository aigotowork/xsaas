/** @aiPurpose Project committed native auth facts without changing authentication outcomes. */
import "server-only";

import type { AuthAnalytics, AuthUserAnalyticsInput, NativeAuthAnalyticsContext } from "./contracts";
import type { AuthAnalyticsDependencies } from "./ports";
import { ANALYTICS_VALUES, type AnalyticsValue } from "@xsaas/saas-server/modules/analytics/contracts.ts";

import { isValidatedAuthAction } from "./action-context";

// The committed create hook marks only this request's analytics intent, never authentication state.
export function createAuthAnalytics({ facts, accountWorkspace, readAttribution, now }: AuthAnalyticsDependencies): AuthAnalytics {
  const createdUsers = new WeakMap<object, string>();
  return { recordAuthUserCreated, recordAuthUserVerified, recordNativeAuthLogin };

  /** Call from user.create.after; method and occurrence time come from auth's atomic registration fact. */
  async function recordAuthUserCreated({ userId, context }: AuthUserAnalyticsInput): Promise<void> {
    if (!context || !isNativeAccountPath(context.path)) {
      return;
    }
    if (context.context) {
      createdUsers.set(context.context, userId);
    }
    if (!context.headers) {
      return;
    }
    try {
      const registration = await facts.findRegistration({ userId });
      const method = registration && ANALYTICS_VALUES.method.find((value) => value === registration.method);
      if (!registration || !method) {
        return;
      }
      const analytics = await readAttribution({ headers: context.headers, userId: null });
      await accountWorkspace.recordFact({ analytics, fact: { kind: "account_created", userId, method, occurredAt: registration.occurredAt } });
    } catch {
      console.error("Native auth analytics recording failed");
    }
  }

  /** Call after a trusted verified user insert/update; immutable first time and source identity make replay idempotent. */
  async function recordAuthUserVerified({ userId, context }: AuthUserAnalyticsInput): Promise<void> {
    if (!context?.headers || !(context.path === "/verify-email" || isNativeAccountPath(context.path))) {
      return;
    }
    try {
      const user = await facts.findVerification({ userId });
      if (!user?.emailVerified || !user.emailVerifiedAt) {
        return;
      }
      const analytics = await readAttribution({ headers: context.headers, userId: context.context?.session?.user.id ?? null });
      await accountWorkspace.recordFact({ analytics, fact: {
        kind: "email_verification", userId, previouslyVerified: false, nowVerified: true, occurredAt: user.emailVerifiedAt.getTime(),
      } });
    } catch {
      console.error("Native auth analytics recording failed");
    }
  }

  /** Call from hooks.after; only a new session from an explicit login can produce a login fact. */
  async function recordNativeAuthLogin({ context }: { context: NativeAuthAnalyticsContext | null }): Promise<void> {
    if (!context?.headers || (isValidatedAuthAction() && context.path === "/sign-in/email")) {
      return;
    }
    const endpoint = context.context;
    const session = endpoint?.newSession;
    const method = nativeLoginMethod(context);
    if (!endpoint || !session || (!method && context.path !== "/verify-email" && context.path !== "/sign-up/email") || endpoint.session) {
      return;
    }
    try {
      const analytics = await readAttribution({ headers: context.headers, userId: null });
      const boundAnalytics = await accountWorkspace.bindAuthentication({ analytics, userId: session.user.id });
      if (!boundAnalytics) {
        return;
      }
      if (!method || createdUsers.get(endpoint) === session.user.id) {
        return;
      }
      await accountWorkspace.recordFact({ analytics: boundAnalytics, fact: {
        kind: "authenticated", attemptId: session.session.id, method, intent: "explicit_login",
        occurredAt: session.session.createdAt?.getTime() ?? now().getTime(),
      } });
    } catch {
      console.error("Native auth analytics recording failed");
    }
  }

}

function isNativeAccountPath(path?: string): boolean {
  return path === "/sign-up/email" || path === "/sign-in/social" || Boolean(path?.startsWith("/callback/"));
}

function nativeLoginMethod(context: NativeAuthAnalyticsContext): AnalyticsValue<"method"> | null {
  if (context.path === "/sign-in/email") {
    return "password";
  }
  if (context.path === "/passkey/verify-authentication") {
    return "passkey";
  }
  if (context.path === "/sign-in/social" || context.path?.startsWith("/callback/")) {
    const provider = context.params?.id ?? context.body?.provider;
    return typeof provider !== "string" || !provider ? null : provider === "google" || provider === "github" ? provider : "oidc";
  }
  return null;
}
