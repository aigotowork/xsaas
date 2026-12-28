import { describe, expect, test } from "vitest";

import { DEFAULT_LOCALE, ENABLED_LOCALES, LOCALE_COOKIE_MAX_AGE, LOCALE_COOKIE_NAME, LOCALE_DETECTION, LOCALE_HEADER_NAME, LOCALE_DESCRIPTORS, LOCALE_LABELS, LOCALES, getOpenGraphLocales } from "./config";
import { buildLocaleCookieValue } from "@xsaas/i18n/locale-cookie.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";

// The as-needed prefix contract is SEO-critical: the default locale is served at the bare path and
// every other locale is prefixed. `src/i18n/routing/middleware.test.ts` pins the route decision
// that follows from it; this file pins values shared by the middleware, switcher, and edge cache.
describe("locale routing configuration", () => {
  test.each(LOCALES)("registers pure display metadata for %s without changing route identity", (locale) => {
    const descriptor = LOCALE_DESCRIPTORS[locale];
    expect(new Intl.Locale(descriptor.intlLocale).language).toBe(new Intl.Locale(locale).language);
    expect(LOCALE_LABELS[locale]).toBe(descriptor.label);
    expect(["ltr", "rtl"]).toContain(descriptor.direction);
    expect(getOpenGraphLocales(locale)).toEqual({
      locale: descriptor.openGraphLocale,
      alternateLocale: ENABLED_LOCALES.filter((alternate) => alternate !== locale).map((alternate) => LOCALE_DESCRIPTORS[alternate].openGraphLocale),
    });
  });

  test.each(ENABLED_LOCALES)("serves %s at its as-needed URL", (locale) => {
    expect(localizedPathname({ pathname: "/blog", locale })).toBe(
      locale === DEFAULT_LOCALE ? "/blog" : `/${locale}/blog`,
    );
    expect(localizedPathname({ pathname: "/blog", locale, forcePrefix: true })).toBe(
      `/${locale}/blog`,
    );
  });

  test("serves a subset of the catalog that always contains the default locale", () => {
    expect(ENABLED_LOCALES).toContain(DEFAULT_LOCALE);
    expect(LOCALES).toEqual(expect.arrayContaining([...ENABLED_LOCALES]));
  });

  // With one served locale there is nothing to negotiate onto, so detection follows the served set.
  test("negotiates only while more than the default locale is served", () => {
    expect(LOCALE_DETECTION).toBe(ENABLED_LOCALES.length > 1);
  });

  // A forwarded request header name is compared in lowercase.
  test("forwards the resolved locale under a lowercase header name", () => {
    expect(LOCALE_HEADER_NAME).toBe(LOCALE_HEADER_NAME.toLowerCase());
  });

  // Every writer of this cookie goes through `buildLocaleCookieValue`, so the attributes cannot drift.
  test("writes the locale cookie under the shared name and lifetime", () => {
    expect(buildLocaleCookieValue(DEFAULT_LOCALE)).toBe(
      `${LOCALE_COOKIE_NAME}=${DEFAULT_LOCALE}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax`,
    );
  });
});
