import { beforeEach, describe, expect, test, vi } from "vitest";
import { cookies, headers } from "next/headers";

import { DEFAULT_LOCALE, ENABLED_LOCALES, LOCALE_DETECTION, LOCALE_HEADER_NAME } from "@xsaas/app/config/i18n/config.ts";

// Mutable stores the mocked next/headers reads from, reset per test.
let cookieValue: string | undefined;
let acceptLanguage: string | null;
let forwardedLocale: string | null;

vi.mock("server-only", () => ({}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      cookieValue === undefined ? undefined : { name, value: cookieValue },
  })),
  headers: vi.fn(async () => ({
    get: (name: string) => {
      const lowerName = name.toLowerCase();
      if (lowerName === LOCALE_HEADER_NAME) {
        return forwardedLocale;
      }

      return lowerName === "accept-language" ? acceptLanguage : null;
    },
  })),
}));

// Missing identity capability, an anonymous request and an unset preference all supply no stored locale.
let preferredLocale: string | null | undefined;
const { readStoredLocaleMock, getBearerPrincipalMock } = vi.hoisted(() => ({
  readStoredLocaleMock: vi.fn(),
  getBearerPrincipalMock: vi.fn(),
}));
vi.mock("@xsaas/app/server/request-locale.ts", () => ({
  readStoredLocale: readStoredLocaleMock,
}));
vi.mock("@xsaas/saas-server/runtime/operation/principal.ts", () => ({
  getBearerPrincipal: getBearerPrincipalMock,
}));

const { getUserLocale } = await import("./locale");

// A served locale and one that is not, derived from the enabled list so this stays correct if downstream
// projects change LOCALES. When i18n is disabled the enabled set is just the default, so `supportedLocale`
// collapses to it and getUserLocale (which short-circuits to the default) still satisfies every expectation below.
const supportedLocale = ENABLED_LOCALES[ENABLED_LOCALES.length - 1];
const unsupportedLocale = "zz";
// A second served locale when there is one, so "cookie beats preference" compares two different values.
const otherLocale = ENABLED_LOCALES.find((locale) => locale !== supportedLocale) ?? DEFAULT_LOCALE;

beforeEach(() => {
  cookieValue = undefined;
  acceptLanguage = null;
  forwardedLocale = null;
  preferredLocale = null;
  getBearerPrincipalMock.mockReset();
  readStoredLocaleMock.mockReset();
  readStoredLocaleMock.mockImplementation(async () => preferredLocale ?? null);
  vi.mocked(cookies).mockClear();
  vi.mocked(headers).mockClear();
});

describe("getUserLocale", () => {
  test.runIf(LOCALE_DETECTION)("uses bearer preference without framework or stored-session reads", async () => {
    getBearerPrincipalMock.mockReturnValue({ user: { preferredLocale: supportedLocale } });
    forwardedLocale = otherLocale;
    cookieValue = otherLocale;

    await expect(getUserLocale()).resolves.toBe(supportedLocale);
    expect(headers).not.toHaveBeenCalled();
    expect(cookies).not.toHaveBeenCalled();
    expect(readStoredLocaleMock).not.toHaveBeenCalled();
  });

  test.each([null, unsupportedLocale])("an unusable bearer preference %j falls directly to default", async (preferred) => {
    getBearerPrincipalMock.mockReturnValue({ user: { preferredLocale: preferred } });
    forwardedLocale = supportedLocale;
    cookieValue = supportedLocale;
    acceptLanguage = supportedLocale;

    await expect(getUserLocale()).resolves.toBe(DEFAULT_LOCALE);
    expect(headers).not.toHaveBeenCalled();
    expect(cookies).not.toHaveBeenCalled();
    expect(readStoredLocaleMock).not.toHaveBeenCalled();
  });

  // The URL the visitor is on beats the cookie, so an email sent from `/es/sign-up` is Spanish.
  test.runIf(LOCALE_DETECTION)("the forwarded URL locale wins over the cookie", async () => {
    forwardedLocale = supportedLocale;
    cookieValue = otherLocale;
    preferredLocale = otherLocale;
    acceptLanguage = `${otherLocale};q=0.9`;

    await expect(getUserLocale()).resolves.toBe(supportedLocale);
    expect(readStoredLocaleMock).not.toHaveBeenCalled();
  });

  test("ignores a forwarded locale the app does not serve", async () => {
    forwardedLocale = unsupportedLocale;
    cookieValue = supportedLocale;

    await expect(getUserLocale()).resolves.toBe(supportedLocale);
  });

  test("prefers a valid locale cookie over the header", async () => {
    cookieValue = supportedLocale;
    acceptLanguage = `${DEFAULT_LOCALE};q=0.9`;

    await expect(getUserLocale()).resolves.toBe(supportedLocale);
  });

  test("ignores an unsupported cookie and negotiates the header", async () => {
    cookieValue = unsupportedLocale;
    acceptLanguage = `${supportedLocale}-XX,${supportedLocale};q=0.9`;

    await expect(getUserLocale()).resolves.toBe(supportedLocale);
  });

  test("negotiates the highest-quality supported language from the header", async () => {
    acceptLanguage = `${unsupportedLocale};q=1.0, ${supportedLocale};q=0.7`;

    await expect(getUserLocale()).resolves.toBe(supportedLocale);
  });

  test("falls back to the default locale when nothing matches", async () => {
    acceptLanguage = `${unsupportedLocale}-XX,${unsupportedLocale};q=0.9`;

    await expect(getUserLocale()).resolves.toBe(DEFAULT_LOCALE);
  });

  test("falls back to the default locale with no cookie or header", async () => {
    await expect(getUserLocale()).resolves.toBe(DEFAULT_LOCALE);
  });

  test("uses the stored preference when no cookie is set", async () => {
    preferredLocale = supportedLocale;
    acceptLanguage = `${DEFAULT_LOCALE};q=0.9`;
    await expect(getUserLocale()).resolves.toBe(supportedLocale);
  });

  // The cookie is this device's latest choice; the stored preference may predate it.
  test("the cookie wins over the stored preference", async () => {
    cookieValue = supportedLocale;
    preferredLocale = otherLocale;
    await expect(getUserLocale()).resolves.toBe(supportedLocale);
  });

  test("reads the stored preference when the cookie is unsupported", async () => {
    cookieValue = unsupportedLocale;
    preferredLocale = supportedLocale;
    acceptLanguage = `${DEFAULT_LOCALE};q=0.9`;
    await expect(getUserLocale()).resolves.toBe(supportedLocale);
  });

  test("ignores an unsupported stored preference and negotiates the header", async () => {
    preferredLocale = unsupportedLocale;
    acceptLanguage = `${supportedLocale};q=0.9`;
    await expect(getUserLocale()).resolves.toBe(supportedLocale);
  });

  test("never reads the session when the cookie decides", async () => {
    cookieValue = supportedLocale;
    preferredLocale = otherLocale;
    await getUserLocale();
    expect(readStoredLocaleMock).not.toHaveBeenCalled();
  });

  test("an anonymous visitor with no cookie gets the header", async () => {
    preferredLocale = undefined;
    acceptLanguage = `${supportedLocale};q=0.9`;
    await expect(getUserLocale()).resolves.toBe(supportedLocale);
  });

  test.runIf(LOCALE_DETECTION)("reads the selected stored preference afresh for each unresolved request", async () => {
    readStoredLocaleMock.mockResolvedValueOnce(supportedLocale).mockResolvedValueOnce(otherLocale);

    await expect(getUserLocale()).resolves.toBe(supportedLocale);
    await expect(getUserLocale()).resolves.toBe(otherLocale);
    expect(readStoredLocaleMock).toHaveBeenCalledTimes(2);
  });

  test.runIf(LOCALE_DETECTION)("propagates selected preference storage failures", async () => {
    const failure = new Error("Stored preference unavailable");
    readStoredLocaleMock.mockRejectedValueOnce(failure);
    acceptLanguage = supportedLocale;

    await expect(getUserLocale()).rejects.toBe(failure);
  });
});
