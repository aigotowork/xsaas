import { afterEach, describe, expect, test, vi } from "vitest";

import { defineLocaleConfig } from "./config.ts";

const LOCALES = ["fr", "ar"] as const;
const DEFAULT_LOCALE = "ar";
const LOCALE_DESCRIPTORS = {
  fr: { intlLocale: "fr-FR", label: "Français", openGraphLocale: "fr_FR", direction: "ltr" },
  ar: { intlLocale: "ar", label: "العربية", openGraphLocale: "ar_AR", direction: "rtl" },
} as const;

afterEach(() => {
  vi.doUnmock("@xsaas/app/config/i18n/config.ts");
  vi.resetModules();
});

describe.each([true, false])("selected application locales, enabled=%s", (enabled) => {
  test("routing consumes the selected product's default and served set", async () => {
    const config = defineLocaleConfig({ locales: LOCALES, defaultLocale: DEFAULT_LOCALE, descriptors: LOCALE_DESCRIPTORS, enabled });
    vi.resetModules();
    vi.doMock("@xsaas/app/config/i18n/config.ts", () => ({
      LOCALES,
      DEFAULT_LOCALE,
      LOCALE_DESCRIPTORS,
      ENABLED_LOCALES: config.enabledLocales,
      LOCALE_DETECTION: config.localeDetection,
      isEnabledLocale: config.isEnabledLocale,
    }));
    const { resolveRequestLocale, negotiateAcceptLanguage } = await import("./routing/resolve-locale.ts");
    // The dependency mock changes locale identity; preserve the native input shape and result type.
    const { localizedPathname: pathFor } = await vi.importActual<IndependentLocalePathnameModule>("./localized-pathname.ts");
    const { matchLocalePrefix, stripLocalePrefix } = await import("./locale-prefix.ts");

    expect(pathFor({ pathname: "/dashboard", locale: DEFAULT_LOCALE })).toBe("/dashboard");
    expect(pathFor({ pathname: "/dashboard", locale: DEFAULT_LOCALE, forcePrefix: true })).toBe("/ar/dashboard");
    expect(resolveRequestLocale({ pathname: "/dashboard", cookieLocale: "en", acceptLanguage: "en" })).toEqual({ locale: DEFAULT_LOCALE, pathname: "/dashboard" });
    expect(negotiateAcceptLanguage("fr-FR")).toBe(enabled ? "fr" : DEFAULT_LOCALE);
    expect(resolveRequestLocale({ pathname: "/dashboard", cookieLocale: "fr", acceptLanguage: "ar" }).locale).toBe(enabled ? "fr" : DEFAULT_LOCALE);
    expect(matchLocalePrefix("/fr/dashboard")).toEqual(enabled ? { locale: "fr", pathname: "/dashboard" } : null);
    expect(stripLocalePrefix("/fr/dashboard")).toBe("/dashboard");
  });
});

type NativeLocalizedPathname = typeof import("./localized-pathname.ts").localizedPathname;

interface IndependentLocalePathnameInput extends Omit<Parameters<NativeLocalizedPathname>[0], "locale"> {
  locale: (typeof LOCALES)[number];
}

interface IndependentLocalePathnameModule {
  localizedPathname(input: IndependentLocalePathnameInput): ReturnType<NativeLocalizedPathname>;
}
