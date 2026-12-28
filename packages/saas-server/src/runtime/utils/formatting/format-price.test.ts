import { describe, expect, test } from "vitest";
import { DEFAULT_LOCALE, LOCALES, LOCALE_DESCRIPTORS } from "@xsaas/app/config/i18n/config.ts";
import { currencyMinorUnitDigits } from "./currency-units";
import { formatPrice } from "./format-price";

describe("currency charge units", () => {
  test.each([
    { currency: "usd", amount: 1234, major: 12.34, digits: 2 },
    { currency: "jpy", amount: 1234, major: 1234, digits: 0 },
    { currency: "kwd", amount: 1234, major: 1.234, digits: 3 },
    { currency: "bhd", amount: 1234, major: 1.234, digits: 3 },
    { currency: "isk", amount: 500, major: 5, digits: 2 },
    { currency: "ugx", amount: 500, major: 5, digits: 2 },
    { currency: "huf", amount: 1045, major: 10.45, digits: 2 },
    { currency: "twd", amount: 1045, major: 10.45, digits: 2 },
    { currency: "afn", amount: 1045, major: 10.45, digits: 2 },
    { currency: "iqd", amount: 1234, major: 1.234, digits: 3 },
    { currency: "clf", amount: 12345, major: 1.2345, digits: 4 },
  ])("formats $currency $amount using $digits source decimal places", ({ currency, amount, major, digits }) => {
    expect(currencyMinorUnitDigits(currency)).toBe(digits);
    expect(formatPrice({ amount, currency, locale: DEFAULT_LOCALE, trailingZeroes: true })).toBe(
      new Intl.NumberFormat(LOCALE_DESCRIPTORS[DEFAULT_LOCALE].intlLocale, {
        style: "currency", currency: currency.toUpperCase(), maximumFractionDigits: digits,
      }).format(major),
    );
  });

  test.each(LOCALES)("preserves exact fractional and compact whole prices in %s", (locale) => {
    const intlLocale = LOCALE_DESCRIPTORS[locale].intlLocale;
    expect(formatPrice({ amount: 1000, currency: "USD", locale })).toBe(
      new Intl.NumberFormat(intlLocale, { style: "currency", currency: "USD", minimumFractionDigits: 0 }).format(10),
    );
    expect(formatPrice({ amount: 1001, currency: "KWD", locale })).toBe(
      new Intl.NumberFormat(intlLocale, { style: "currency", currency: "KWD" }).format(1.001),
    );
    expect(formatPrice({ amount: 1200, currency: "USD", locale, currencyDisplay: "code", trailingZeroes: true })).toBe(
      new Intl.NumberFormat(intlLocale, { style: "currency", currency: "USD", currencyDisplay: "code" }).format(12),
    );
  });

  test.each([0, -1234])("preserves zero or negative monetary facts (%s)", (amount) => {
    expect(formatPrice({ amount, currency: "KWD", locale: DEFAULT_LOCALE, trailingZeroes: true })).toBe(
      new Intl.NumberFormat(LOCALE_DESCRIPTORS[DEFAULT_LOCALE].intlLocale, { style: "currency", currency: "KWD" }).format(amount / 1000),
    );
  });
});
