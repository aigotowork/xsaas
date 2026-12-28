import { formatDistanceToNow } from "date-fns/formatDistanceToNow";
import { enUS } from "date-fns/locale/en-US";
import { es } from "date-fns/locale/es";
import { zhCN } from "date-fns/locale/zh-CN";

import { DEFAULT_TIME_ZONE, LOCALE_DESCRIPTORS, type Locale } from "@xsaas/app/config/i18n/config.ts";

const DATE_FNS_LOCALES = {
  en: enUS,
  es,
  zh: zhCN,
} as const satisfies Record<Locale, typeof enUS>;

// `locale` is required (no default) so TypeScript surfaces every call site
// that would otherwise silently format in the default locale.
export function formatDate(date: string | Date, locale: Locale): string {
  const dateObj = typeof date === "string" ? new Date(date) : date;

  return new Intl.DateTimeFormat(LOCALE_DESCRIPTORS[locale].intlLocale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: DEFAULT_TIME_ZONE,
  }).format(dateObj);
}

export function formatDateTime(date: string | Date | number, locale: Locale): string {
  return new Intl.DateTimeFormat(LOCALE_DESCRIPTORS[locale].intlLocale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: DEFAULT_TIME_ZONE,
    timeZoneName: "short",
  }).format(new Date(date));
}

export function formatRelativeDateTime(date: string | Date | number, locale: Locale): string {
  return formatDistanceToNow(new Date(date), {
    addSuffix: true,
    locale: DATE_FNS_LOCALES[locale],
  });
}
