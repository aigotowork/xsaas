import { SITE_URL } from "@xsaas/app/config/constants.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "./localized-pathname.ts";

/** Build a localized URL using the selected site or an explicit request-origin base. */
export function absoluteLocalizedUrl({ pathname, locale, baseUrl = SITE_URL }: {
  pathname: string;
  locale: Locale;
  baseUrl?: string;
}): string {
  // URL resolution would discard a base pathname; string joining retains preview/subpath bases.
  const siteUrl = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return `${siteUrl}${localizedPathname({ pathname, locale })}`;
}
