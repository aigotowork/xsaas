import { isKnownLocale, LOCALE_DESCRIPTORS } from "@xsaas/app/config/i18n/config.ts";
import { currencyMinorUnitDigits } from "./currency-units";

// Formats a Stripe smallest-unit amount (e.g. cents) in the viewer's app locale. Shared
// by billing UI on both server and client; whole amounts drop the fraction digits.
// The locale is explicit because `undefined` would use the runtime's default locale,
// which on the server is the Worker's, not the visitor's.
export function formatPrice({ amount, currency, locale, currencyDisplay = "symbol", trailingZeroes = false }: {
  amount: number;
  currency: string;
  locale: string;
  currencyDisplay?: "symbol" | "code";
  trailingZeroes?: boolean;
}): string {
  const digits = currencyMinorUnitDigits(currency);
  const divisor = 10 ** digits;
  return new Intl.NumberFormat(isKnownLocale(locale) ? LOCALE_DESCRIPTORS[locale].intlLocale : locale, {
    style: "currency",
    currency: currency.toUpperCase(),
    currencyDisplay,
    minimumFractionDigits: trailingZeroes ? undefined : amount % divisor === 0 ? 0 : digits,
    maximumFractionDigits: digits,
  }).format(amount / divisor);
}
