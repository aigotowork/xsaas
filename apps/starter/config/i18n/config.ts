import { defineLocaleConfig, type LocaleDescriptor } from "@xsaas/i18n/config.ts";

// Product locale identities and display metadata are authored together; all derived policies use them.
export const LOCALES = ["en", "es", "zh"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const I18N_ENABLED = true;

export const LOCALE_DESCRIPTORS = {
  en: { intlLocale: "en", label: "English", openGraphLocale: "en_US", direction: "ltr" },
  es: { intlLocale: "es", label: "Español", openGraphLocale: "es_ES", direction: "ltr" },
  zh: { intlLocale: "zh-Hans", label: "简体中文", openGraphLocale: "zh_CN", direction: "ltr" },
} as const satisfies Record<Locale, LocaleDescriptor>;

const localeConfig = defineLocaleConfig({ locales: LOCALES, defaultLocale: DEFAULT_LOCALE, descriptors: LOCALE_DESCRIPTORS, enabled: I18N_ENABLED });
export const {
  enabledLocales: ENABLED_LOCALES,
  labels: LOCALE_LABELS,
  localeDetection: LOCALE_DETECTION,
  isKnownLocale,
  isEnabledLocale,
  getOpenGraphLocales,
} = localeConfig;

export const LOCALE_HEADER_NAME = "x-app-locale";
// A deterministic display zone prevents SSR and hydration from disagreeing about dates.
export const DEFAULT_TIME_ZONE = "UTC";
export const LOCALE_COOKIE_NAME = "selected_locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
