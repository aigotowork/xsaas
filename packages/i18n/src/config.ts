/** Product-owned locale facts consumed by the framework-neutral translation runtime. */
export interface LocaleDescriptor {
  intlLocale: string;
  label: string;
  openGraphLocale: string;
  direction: "ltr" | "rtl";
}

/** Derive served locales and display projections without importing any application module. */
export function defineLocaleConfig<const Locales extends readonly [string, ...string[]]>({ locales, defaultLocale, descriptors, enabled }: {
  locales: Locales;
  defaultLocale: Locales[number];
  descriptors: Readonly<Record<Locales[number], LocaleDescriptor>>;
  enabled: boolean;
}) {
  type Locale = Locales[number];
  const enabledLocales: readonly Locale[] = Object.freeze(enabled ? [...locales] : [defaultLocale]);
  const labels = Object.fromEntries(locales.map((locale: Locale) => [locale, descriptors[locale].label])) as Record<Locale, string>;

  function isKnownLocale(value: string): value is Locale {
    return (locales as readonly string[]).includes(value);
  }

  function isEnabledLocale(value: string | null | undefined): value is Locale {
    return typeof value === "string" && (enabledLocales as readonly string[]).includes(value);
  }

  function getOpenGraphLocales(locale: Locale) {
    return {
      locale: descriptors[locale].openGraphLocale,
      alternateLocale: enabledLocales.filter((alternate) => alternate !== locale).map((alternate) => descriptors[alternate].openGraphLocale),
    };
  }

  return { enabledLocales, labels, localeDetection: enabledLocales.length > 1, isKnownLocale, isEnabledLocale, getOpenGraphLocales };
}
