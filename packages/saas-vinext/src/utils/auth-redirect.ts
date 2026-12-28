import "server-only";

import type { Route } from "next";
import { headers } from "next/headers";
import { getLocale } from "@xsaas/saas-vinext/i18n/server.ts";

import { REDIRECT_AFTER_SIGN_IN } from "@xsaas/app/config/constants.ts";
import { resolveSafePostAuthPath } from "@xsaas/i18n/routing/post-auth-target.ts";
import { localizeHref } from "@xsaas/i18n/routing/localize-href.ts";
import { redirect } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getCurrentSession, requireAdmin } from "@xsaas/saas-vinext/utils/auth.ts";
import type { CurrentSession, SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";

interface RedirectAuthenticatedUserParams {
  redirectPath: Route;
  /** A trusted origin supplied by the Host for a separate document. */
  documentOrigin?: string;
  shouldRedirect?: (session: NonNullable<SessionValidationResult>) => boolean;
}

export function getSafeRedirectPath({ value, fallback = REDIRECT_AFTER_SIGN_IN }: {
  value?: string;
  fallback?: Route;
}): Route {
  return resolveSafePostAuthPath(value) ?? fallback;
}

// Every page lives under `[locale]`, so a plain `redirect` would drop the active locale prefix.
// Builds the `redirect` query param itself — the sign-in page only honors `?redirect=`.
export async function redirectToSignIn(returnTo?: string): Promise<never> {
  const locale = await getLocale();
  const href = returnTo
    ? `/sign-in?redirect=${encodeURIComponent(returnTo)}`
    : "/sign-in";
  return redirect({ href, locale });
}

// Admin pages take the non-throwing guard and redirect home instead: a thrown ActionError
// would render as a 500, not as "this area is for admins".
export async function requireAdminOrRedirectHome(): Promise<CurrentSession> {
  const session = await requireAdmin({ doNotThrowError: true });

  if (!session) {
    return redirect({ href: "/", locale: await getLocale() });
  }

  return session;
}

export async function redirectAuthenticatedUser({
  redirectPath,
  documentOrigin,
  shouldRedirect,
}: RedirectAuthenticatedUserParams): Promise<SessionValidationResult> {
  const session = await getCurrentSession();
  const requestHeaders = await headers();
  const acceptHeader = requestHeaders.get("accept") ?? "";
  const isRscRequest =
    requestHeaders.get("rsc") === "1" ||
    requestHeaders.has("next-router-state-tree") ||
    acceptHeader.includes("text/x-component");
  const isServerActionRequest = requestHeaders.has("next-action") || isRscRequest;

  if (session && !isServerActionRequest && (!shouldRedirect || shouldRedirect(session))) {
    const locale = await getLocale();
    const href = documentOrigin ? new URL(localizeHref({ href: redirectPath, locale }), documentOrigin).href : redirectPath;
    return redirect({ href, locale });
  }

  return session;
}
