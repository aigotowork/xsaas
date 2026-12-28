import { describe, expect, test } from "vitest";

import { DEFAULT_LOCALE, ENABLED_LOCALES, LOCALE_DETECTION } from "@xsaas/app/config/i18n/config.ts";
import { negotiateAcceptLanguage, resolveRequestLocale, selectAcceptLanguageLocale } from "./resolve-locale";

// A served locale and one that is not, derived from the enabled list for template safety. When i18n
// is disabled the served set is just the default, so `supportedLocale` collapses to it.
const supportedLocale = ENABLED_LOCALES[ENABLED_LOCALES.length - 1];
const unsupportedLocale = "zz";
const alternateLocale = ENABLED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE);

function resolve({
  pathname = "/",
  cookieLocale = null,
  acceptLanguage = null,
}: {
  pathname?: string;
  cookieLocale?: string | null;
  acceptLanguage?: string | null;
} = {}) {
  return resolveRequestLocale({ pathname, cookieLocale, acceptLanguage });
}

describe("negotiateAcceptLanguage", () => {
  test.each([
    ["no header", null],
    ["an empty header", ""],
    ["a wildcard", "*"],
    ["a wildcard with a quality value", "*;q=0.5"],
    ["a list of wildcards", "*, *;q=0.1"],
  ])("negotiates the default locale for %s", (_label, header) => {
    expect(negotiateAcceptLanguage(header)).toBe(DEFAULT_LOCALE);
  });

  test("falls back to the default locale when no tag matches", () => {
    expect(negotiateAcceptLanguage(unsupportedLocale)).toBe(DEFAULT_LOCALE);
  });

  test("negotiates the highest-quality supported language", () => {
    expect(negotiateAcceptLanguage(`${unsupportedLocale};q=1.0, ${supportedLocale};q=0.7`)).toBe(
      supportedLocale,
    );
  });

  test("matches a regional tag on its base language", () => {
    expect(negotiateAcceptLanguage(`${supportedLocale}-XX`)).toBe(supportedLocale);
  });

  test.each(ENABLED_LOCALES)("matches script and regional subtags for %s", (locale) => {
    const languageTag = new Intl.Locale(locale).maximize().toString();
    expect(negotiateAcceptLanguage(`${languageTag}, ${unsupportedLocale};q=0.9`)).toBe(locale);
  });

  test("negotiates past a wildcard that outranks every real tag", () => {
    expect(negotiateAcceptLanguage(`*;q=1.0, ${supportedLocale};q=0.5`)).toBe(supportedLocale);
  });
});

describe("language negotiation independent of configured catalogs", () => {
  const locales = ["en", "es", "pt-BR", "pt-PT", "zh", "zh-Hans", "zh-Hant", "sr-Cyrl", "sr-Latn"] as const;
  function select(header: string) {
    return selectAcceptLanguageLocale({ header, locales, defaultLocale: locales[0] });
  }

  test.each(["0", "0.000", "bogus", "-1", "1.1", "2", "Infinity", "NaN", "0.5junk", ".5", "0.1234", "", "1=oops"])(
    "rejects a zero or invalid q=%s rather than partially parsing it",
    (quality) => {
      expect(select(`es;q=${quality}`)).toBe(locales[0]);
      expect(select(`es;q=${quality}, pt-PT;q=0.5`)).toBe("pt-PT");
    },
  );

  test.each(["es;q", "es;q=0.7;q=1", "es;q=0;q=1", "es;q=0, zz;q=1", "not_a_tag", "invalid-abcdefghi"])("ignores invalid or unacceptable range %s", (header) => {
    expect(select(header)).toBe(locales[0]);
  });

  test.each([
    ["pt-PT", "pt-PT"],
    ["PT-br", "pt-BR"],
    ["zh-Hant", "zh-Hant"],
    ["zh-Hant-TW", "zh-Hant"],
    ["zh-TW", "zh-Hant"],
    ["zh-CN", "zh-Hans"],
    ["sr-Latn-RS", "sr-Latn"],
    ["es-MX", "es"],
    ["es-u-nu-latn", "es"],
    ["es;q=0.5, pt-PT;q=0.8", "pt-PT"],
    ["pt-PT;q=0.8, es;q=0.8", "pt-PT"],
    ["es;q=0.8, pt-PT;q=0.8", "es"],
    [" es ; Q = 0.7 , pt-PT;q=0.5 ", "es"],
    ["*;q=1, pt-PT;q=0.5", "pt-PT"],
  ])("matches %s to %s before a base-language fallback", (header, expected) => {
    expect(select(header)).toBe(expected);
  });

  test("keeps a generic catalog as an intentional fallback for an unavailable script", () => {
    expect(selectAcceptLanguageLocale({ header: "zh-Hant-TW", locales: ["en", "zh"], defaultLocale: "en" })).toBe("zh");
  });

  test("does not substitute an incompatible explicit script without a generic catalog", () => {
    expect(selectAcceptLanguageLocale({ header: "zh-Hant-TW", locales: ["en", "zh-Hans"], defaultLocale: "en" })).toBe("en");
  });

  test("falls back between compatible regional catalogs when no generic catalog is registered", () => {
    expect(selectAcceptLanguageLocale({ header: "pt-AO", locales: ["en", "pt-PT"], defaultLocale: "en" })).toBe("pt-PT");
  });

  test("does not negotiate a disabled locale", () => {
    expect(selectAcceptLanguageLocale({ header: "pt-PT", locales: ["en"], defaultLocale: "en" })).toBe("en");
  });
});

describe("resolveRequestLocale", () => {
  test.each(ENABLED_LOCALES)("reads the %s URL prefix, whatever else the request says", (locale) => {
    expect(
      resolve({
        pathname: `/${locale}/blog`,
        cookieLocale: unsupportedLocale,
        acceptLanguage: unsupportedLocale,
      }),
    ).toEqual({
      locale,
      pathname: "/blog",
    });
  });

  test("hands back the whole path when it carries no prefix", () => {
    expect(resolve({ pathname: "/blog" })).toMatchObject({ pathname: "/blog" });
  });

  test("falls back to the default locale when nothing names one", () => {
    expect(resolve()).toMatchObject({ locale: DEFAULT_LOCALE });
  });

  test("ignores a cookie the served set no longer holds", () => {
    expect(resolve({ cookieLocale: unsupportedLocale })).toMatchObject({
      locale: DEFAULT_LOCALE,
    });
  });

  test.runIf(LOCALE_DETECTION && alternateLocale !== undefined)(
    "prefers the cookie over Accept-Language",
    () => {
      expect(
        resolve({ cookieLocale: alternateLocale, acceptLanguage: DEFAULT_LOCALE }),
      ).toMatchObject({ locale: alternateLocale });
    },
  );

  test.runIf(LOCALE_DETECTION && alternateLocale !== undefined)(
    "negotiates Accept-Language when no cookie names a locale",
    () => {
      expect(resolve({ acceptLanguage: `${alternateLocale}-XX;q=0.9` })).toMatchObject({
        locale: alternateLocale,
      });
    },
  );

  test.runIf(!LOCALE_DETECTION)("negotiates nothing while one locale is served", () => {
    expect(resolve({ cookieLocale: unsupportedLocale, acceptLanguage: unsupportedLocale })).toMatchObject({
      locale: DEFAULT_LOCALE,
    });
  });

  // Pins the split between "what locale is this request" and "what locale is this person". A stored
  // `preferredLocale` answers the second question only; `getUserLocale` in `../locale.ts` reads it.
  // Adding it here would cost a D1 query at the edge on every public page.
  test("takes no user, so a stored preference can never decide a request", () => {
    expect(resolveRequestLocale).toHaveLength(1);
    expect(resolve({ acceptLanguage: DEFAULT_LOCALE })).toMatchObject({ locale: DEFAULT_LOCALE });
  });
});
