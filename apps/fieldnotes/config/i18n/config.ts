import { defineLocaleConfig } from "@xsaas/i18n/config.ts";

export const LOCALES = ["en", "es"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "es";
const I18N_ENABLED = true;
export const LOCALE_DESCRIPTORS = { en: { intlLocale: "en-GB", label: "English", openGraphLocale: "en_GB", direction: "ltr" }, es: { intlLocale: "es-ES", label: "Español", openGraphLocale: "es_ES", direction: "ltr" } } as const;
const configuration = defineLocaleConfig({ locales: LOCALES, defaultLocale: DEFAULT_LOCALE, descriptors: LOCALE_DESCRIPTORS, enabled: I18N_ENABLED });
export const { enabledLocales: ENABLED_LOCALES, labels: LOCALE_LABELS, localeDetection: LOCALE_DETECTION, isKnownLocale, isEnabledLocale, getOpenGraphLocales } = configuration;
export const LOCALE_HEADER_NAME = "x-app-locale";
export const DEFAULT_TIME_ZONE = "UTC";
export const LOCALE_COOKIE_NAME = "fieldnotes_locale";
export const LOCALE_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;
