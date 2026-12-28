import { DEFAULT_LOCALE, ENABLED_LOCALES, isEnabledLocale, LOCALE_DETECTION, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { matchLocalePrefix } from "../locale-prefix";

interface ResolvedLocale {
  locale: Locale;
  /** Path below the locale prefix. Equals the input when there is none. */
  pathname: string;
}

// An unmatched header falls back to the default; wildcard ranges do not select a language.
export function negotiateAcceptLanguage(header: string | null): Locale {
  return selectAcceptLanguageLocale({ header, locales: ENABLED_LOCALES, defaultLocale: DEFAULT_LOCALE });
}

export function selectAcceptLanguageLocale<L extends string>({ header, locales, defaultLocale }: {
  header: string | null;
  locales: readonly L[];
  defaultLocale: L;
}): L {
  const available = locales.map((locale) => ({ locale, tag: new Intl.Locale(locale) }));
  for (const { tag } of parseAcceptLanguage(header)) {
    const exact = available.find((entry) => entry.tag.baseName === tag.baseName);
    if (exact) {
      return exact.locale;
    }
    const language = available.filter((entry) => entry.tag.language === tag.language);
    const script = tag.script && language.find((entry) => entry.tag.baseName === `${tag.language}-${tag.script}`);
    if (script) {
      return script.locale;
    }
    // Likely subtags let zh-TW select a registered Hant catalog before the generic zh fallback.
    const maximized = tag.maximize();
    const regional = language.find((entry) => entry.tag.baseName !== tag.language && entry.tag.maximize().baseName === maximized.baseName);
    const base = language.find((entry) => entry.tag.baseName === tag.language);
    const compatible = language.find((entry) => entry.tag.maximize().script === maximized.script);
    const match = regional ?? base ?? compatible;
    if (match) {
      return match.locale;
    }
  }
  return defaultLocale;
}

// The one resolver for "what locale is this request": URL prefix, cookie, `Accept-Language`,
// default. `src/proxy.ts` and the edge HTML cache both call it, so a stored page cannot reach a
// visitor the middleware would have redirected. It takes no user on purpose — a stored
// `preferredLocale` answers "what locale is this person", and reading it here costs a D1 query.
export function resolveRequestLocale({
  pathname,
  cookieLocale,
  acceptLanguage,
}: {
  pathname: string;
  cookieLocale: string | null | undefined;
  acceptLanguage: string | null;
}): ResolvedLocale {
  const prefix = matchLocalePrefix(pathname);

  if (prefix) {
    return prefix;
  }

  if (LOCALE_DETECTION) {
    if (isEnabledLocale(cookieLocale)) {
      return { locale: cookieLocale, pathname };
    }

    return { locale: negotiateAcceptLanguage(acceptLanguage), pathname };
  }

  return { locale: DEFAULT_LOCALE, pathname };
}

function parseAcceptLanguage(header: string | null): AcceptLanguageEntry[] {
  const entries: AcceptLanguageEntry[] = [];
  for (const part of header?.split(",") ?? []) {
    const [rawRange, ...params] = part.trim().split(";");
    const range = rawRange.trim();
    const qualityParams = params.map((param) => param.trim()).filter((param) => /^q(?:\s*=|$)/i.test(param));
    const qualityValue = qualityParams[0]?.replace(/^q\s*=\s*/i, "").trim();
    if (qualityParams.length > 1 || (qualityValue !== undefined && !/^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(qualityValue))) {
      continue;
    }
    const quality = qualityValue === undefined ? 1 : Number(qualityValue);
    if (quality === 0 || !/^[a-z]{1,8}(?:-[a-z0-9]{1,8})*$/i.test(range)) {
      continue;
    }
    try {
      entries.push({ quality, tag: new Intl.Locale(range) });
    } catch {
      // Malformed language ranges must not prevent the remaining preferences from negotiating.
    }
  }
  return entries.sort((a, b) => b.quality - a.quality);
}

interface AcceptLanguageEntry {
  quality: number;
  tag: Intl.Locale;
}
