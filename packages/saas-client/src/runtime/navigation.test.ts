import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { localizeHref } from "@xsaas/i18n/routing/localize-href.ts";
import { resolveClientDestination } from "./navigation";

const ownsPath = (pathname: string) => pathname === "/admin" || pathname.startsWith("/admin/");

describe("workspace navigation", () => {
  it.each(ENABLED_LOCALES)("removes only the active %s prefix for router destinations", (locale) => {
    const href = localizeHref({ href: "/admin/cms?cursor=a%2Fb#entry", locale });
    expect(resolveClientDestination({ href, locale, ownsPath })).toEqual({ internal: true, href: "/admin/cms?cursor=a%2Fb#entry" });
  });

  it.each(["/settings?tab=security#keys", "/dashboard", "/adminish"])("leaves the workspace at %s with one locale prefix", (href) => {
    const locale = ENABLED_LOCALES.at(-1) ?? DEFAULT_LOCALE;
    expect(resolveClientDestination({ href, locale, ownsPath })).toEqual({ internal: false, href: localizeHref({ href, locale }) });
  });

  it.each(["https://other.example.test/admin", "//other.example.test/admin", "mailto:help@example.test", "../settings", "#section"])("retains native navigation for %s", (href) => {
    expect(resolveClientDestination({ href, locale: DEFAULT_LOCALE, ownsPath })).toEqual({ href, internal: false });
  });

  it("leaves for an explicitly different locale instead of keeping the old catalogs", () => {
    const locale = ENABLED_LOCALES.find((candidate) => candidate !== DEFAULT_LOCALE);
    if (!locale) {
      return;
    }
    const href = localizeHref({ href: "/admin/cms?draft=1#form", locale });
    expect(resolveClientDestination({ href, locale: DEFAULT_LOCALE, ownsPath })).toEqual({ href, internal: false });
  });
});
