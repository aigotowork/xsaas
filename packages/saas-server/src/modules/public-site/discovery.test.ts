/** @aiPurpose Pin security contact expiry/injection and password-discovery locale signals independently of route I/O. */
import { describe, expect, test, vi } from "vitest";

import { DEFAULT_LOCALE, ENABLED_LOCALES, LOCALE_DETECTION } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";

import { buildSecurityTxt, getChangePasswordPath } from "./discovery";

vi.mock("server-only", () => ({}));

const origin = "https://service.example";
const now = Date.UTC(2030, 0, 1);
const expires = "2030-06-01T00:00:00.000Z";

describe("security contact publication", () => {
  test("publishes a real report destination and keeps the configured expiry fixed", () => {
    const document = buildSecurityTxt({ siteUrl: origin, securityEmail: null, expires, now });
    expect(document).toContain("Contact: " + new URL("/feedback", origin).href);
    expect(document).toContain("Expires: " + expires);
    expect(document).toContain("Policy: " + new URL("/security", origin).href);
    expect(buildSecurityTxt({ siteUrl: origin, securityEmail: null, expires, now: now + 86_400_000 })).toBe(document);
  });

  test.each([Date.parse(expires), Date.parse(expires) + 1])("refuses publication at or after expiry (%s)", (currentTime) => {
    expect(buildSecurityTxt({ siteUrl: origin, securityEmail: null, expires, now: currentTime })).toBeNull();
  });

  test.each(["not-a-timestamp", "2030-13-01T00:00:00Z", ""])("refuses an invalid expiry %s", (invalidExpiry) => {
    expect(buildSecurityTxt({ siteUrl: origin, securityEmail: null, expires: invalidExpiry, now })).toBeNull();
  });

  test("rejects header injection rather than adding attacker-controlled document fields", () => {
    expect(buildSecurityTxt({
      siteUrl: origin,
      securityEmail: "report@service.example\r\nContact: https://attacker.example",
      expires,
      now,
    })).toBeNull();
  });
});

describe("password-manager discovery", () => {
  test.each(ENABLED_LOCALES)("uses %s request signals for the existing reset destination", (locale) => {
    const expectedPath = localizedPathname({
      pathname: "/forgot-password",
      locale: LOCALE_DETECTION ? locale : DEFAULT_LOCALE,
    });

    expect(getChangePasswordPath({
      pathname: "/.well-known/change-password",
      cookieLocale: locale,
      acceptLanguage: DEFAULT_LOCALE,
    })).toBe(expectedPath);
    expect(getChangePasswordPath({
      pathname: "/.well-known/change-password",
      cookieLocale: null,
      acceptLanguage: locale,
    })).toBe(expectedPath);
  });
});

