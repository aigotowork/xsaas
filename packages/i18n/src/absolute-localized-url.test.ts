import { describe, expect, test } from "vitest";

import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { absoluteLocalizedUrl } from "./absolute-localized-url.ts";
import { localizedPathname } from "./localized-pathname.ts";

describe("absolute localized URLs", () => {
  test("uses the selected application's configured site by default", () => {
    expect(absoluteLocalizedUrl({ pathname: "/settings", locale: DEFAULT_LOCALE })).toBe(`${SITE_URL.replace(/\/$/, "")}/settings`);
  });

  test.each(["https://preview.example.com/product", "https://preview.example.com/product/"])("retains an explicit %s base pathname, query and fragment", (baseUrl) => {
    expect(absoluteLocalizedUrl({ pathname: "/settings?tab=profile#email", locale: DEFAULT_LOCALE, baseUrl })).toBe("https://preview.example.com/product/settings?tab=profile#email");
  });

  test.each(ENABLED_LOCALES)("preserves the canonical %s locale path below the explicit base", (locale) => {
    const url = new URL(absoluteLocalizedUrl({ pathname: "docs/start", locale, baseUrl: "https://preview.example.com/product/" }));
    expect(url.origin).toBe("https://preview.example.com");
    expect(url.pathname).toBe(`/product${localizedPathname({ pathname: "/docs/start", locale })}`);
  });
});
