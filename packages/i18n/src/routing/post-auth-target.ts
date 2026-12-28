import { REDIRECT_AFTER_SIGN_IN, SITE_URL } from "@xsaas/app/config/constants.ts";

import { isEnabledLocale, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { relocalizeHref } from "./localize-href";

/** Normalize a return value to a same-site path usable by either browser or Host auth. */
export function resolveSafePostAuthPath(value?: string): `/${string}` | undefined {
  if (!value || value.startsWith("//")) {
    return undefined;
  }
  try {
    const site = new URL(SITE_URL);
    const target = new URL(value, site);
    if (target.origin === site.origin && target.pathname.startsWith("/") && !target.pathname.startsWith("//")) {
      return `/${target.pathname.slice(1)}${target.search}${target.hash}`;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

interface ResolvePostAuthTargetArgs {
  redirectPath?: string;
  activeLocale: Locale;
  /** The stored preference a sign-in returned, or `null` when the account has none. */
  preferredLocale?: Locale | null;
}

interface PostAuthTarget {
  /** The target under the prefix of the locale the user ends up in. */
  href: string;
  /** Set only when that locale differs from the locale of the current URL. */
  switchToLocale: Locale | null;
  /** The locale cookie to write: the stored preference when it is served, else `null`. */
  cookieLocale: Locale | null;
}

// The one rule for where a sign-in lands. The URL prefix decides the page locale, so the target
// moves under the prefix of the locale the user ends up in, even when it carries another prefix.
export function resolvePostAuthTarget({
  redirectPath,
  activeLocale,
  preferredLocale,
}: ResolvePostAuthTargetArgs): PostAuthTarget {
  const cookieLocale = isEnabledLocale(preferredLocale) ? preferredLocale : null;
  const targetLocale = cookieLocale ?? activeLocale;

  return {
    href: relocalizeHref({ href: redirectPath || REDIRECT_AFTER_SIGN_IN, locale: targetLocale }),
    switchToLocale: targetLocale === activeLocale ? null : targetLocale,
    cookieLocale,
  };
}
