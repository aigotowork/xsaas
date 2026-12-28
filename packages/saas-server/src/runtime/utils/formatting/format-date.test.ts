import { afterEach, describe, expect, test, vi } from "vitest";

import { DEFAULT_LOCALE, DEFAULT_TIME_ZONE, LOCALE_DESCRIPTORS, LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { formatDate, formatDateTime, formatRelativeDateTime } from "./format-date";

const DATE = new Date("2024-06-15T12:00:00.000Z");

afterEach(() => {
  vi.useRealTimers();
});

describe("formatDate", () => {
  test.each(LOCALES)("keeps a UTC midnight instant and a date-only value on the same date in %s", (locale) => {
    expect(formatDate("2024-06-15", locale)).toBe(formatDate(new Date("2024-06-15T00:00:00Z"), locale));
    expect(formatDate("2024-06-15T00:30:00Z", locale)).toBe(formatDate("2024-06-14T20:30:00-04:00", locale));
  });

  test("uses explicit formatting metadata for the default locale", () => {
    expect(formatDate(DATE, DEFAULT_LOCALE)).toBe(new Intl.DateTimeFormat(LOCALE_DESCRIPTORS[DEFAULT_LOCALE].intlLocale, {
      year: "numeric", month: "short", day: "numeric", timeZone: DEFAULT_TIME_ZONE,
    }).format(DATE));
  });
});

describe("formatDateTime", () => {
  test.each(LOCALES)("renders the UTC instant with a visible zone in %s", (locale) => {
    const formatter = new Intl.DateTimeFormat(LOCALE_DESCRIPTORS[locale].intlLocale, {
      year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
      timeZone: DEFAULT_TIME_ZONE, timeZoneName: "short",
    });
    const instant = new Date("2024-06-15T00:30:00Z");
    const formatted = formatDateTime(instant, locale);
    expect(formatted).toBe(formatter.format(instant));
    const zone = formatter.formatToParts(instant).find((part) => part.type === "timeZoneName");
    expect(zone?.value).toBeTruthy();
    expect(formatted).toContain(zone!.value);
    expect(formatDateTime("2024-06-14T20:30:00-04:00", locale)).toBe(formatted);
  });
});

describe("formatRelativeDateTime", () => {
  test.each(LOCALES)("formats past and future dates in %s", (locale) => {
    vi.useFakeTimers();
    vi.setSystemTime(DATE);

    const dayMs = 24 * 60 * 60 * 1000;
    const past = DATE.getTime() - dayMs;
    const future = DATE.getTime() + dayMs;
    const pastText = formatRelativeDateTime(past, locale);
    const futureText = formatRelativeDateTime(future, locale);

    expect(pastText).toBeTruthy();
    expect(futureText).toBeTruthy();
    expect(pastText).not.toBe(futureText);
  });
});
