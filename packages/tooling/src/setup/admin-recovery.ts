import { parseSiteUrl } from "@xsaas/saas-server/modules/configuration/policy/site-origin.ts";
import { DEFAULT_LOCALE, isEnabledLocale, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";

/** Open the existing application flow; the setup host never requests a reset or sends mail. */
export function getAdministratorRecovery({ siteUrl, locale }: {
  siteUrl?: string;
  locale: Locale;
}): { signInUrl: string; forgotPasswordUrl: string } | undefined {
  const origin = parseSiteUrl(siteUrl);
  if (!origin) {
    return undefined;
  }
  const servedLocale = isEnabledLocale(locale) ? locale : DEFAULT_LOCALE;
  return {
    signInUrl: new URL(localizedPathname({ pathname: "/sign-in", locale: servedLocale }), origin).href,
    forgotPasswordUrl: new URL(localizedPathname({ pathname: "/forgot-password", locale: servedLocale }), origin).href,
  };
}
