import "server-only";

import { cookies, headers } from "next/headers";

import { getBearerPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { DEFAULT_LOCALE, isEnabledLocale, LOCALE_COOKIE_NAME, LOCALE_DETECTION, LOCALE_HEADER_NAME, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { negotiateAcceptLanguage } from "@xsaas/i18n/routing/resolve-locale.ts";

// The one answer to "what locale is this request": the bearer principal's preference, then the
// locale the selected host proxy forwarded from the URL, then the cookie, the stored preference, and
// Accept-Language. The URL wins so an email sent from `/es/...` matches the page the visitor saw.
export async function getUserLocale(): Promise<Locale> {
  // Same gate as `resolveRequestLocale`: with one served locale every signal resolves to the
  // default, so skip the cookie, session, and header reads.
  if (!LOCALE_DETECTION) {
    return DEFAULT_LOCALE;
  }

  // Bearer requests (API + MCP) are served by plain Worker handlers, outside the App Router
  // request scope where `cookies()`/`headers()` throw. A credential carries no cookie anyway,
  // so the user's stored preference is the only signal there.
  const principal = getBearerPrincipal();
  if (principal) {
    const preferredLocale = principal.user?.preferredLocale;

    return isEnabledLocale(preferredLocale) ? preferredLocale : DEFAULT_LOCALE;
  }

  const headerStore = await headers();
  const forwarded = headerStore.get(LOCALE_HEADER_NAME);
  if (isEnabledLocale(forwarded)) {
    return forwarded;
  }

  // The cookie is the latest choice on this device, so it beats the stored preference.
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
  if (isEnabledLocale(fromCookie)) {
    return fromCookie;
  }

  // Keep identity composition lazy and app-selected; unselected stored preferences return null.
  const { readStoredLocale } = await import("@xsaas/app/server/request-locale.ts");

  const preferred = await readStoredLocale();
  if (isEnabledLocale(preferred)) {
    return preferred;
  }

  return negotiateAcceptLanguage(headerStore.get("accept-language"));
}
