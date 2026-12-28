import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";

import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { getAdministratorRecovery } from "../admin-recovery.ts";
import { AdministratorAccess } from "../ui/frontend/components/administrator-access.tsx";

const SITE_URL = "https://operator-app.example.com";

describe("administrator recovery continuation", () => {
  test.each(ENABLED_LOCALES)("uses the exact configured origin and canonical %s auth routes", (locale) => {
    const recovery = getAdministratorRecovery({ siteUrl: `${SITE_URL}/`, locale });
    expect(recovery).toEqual({
      signInUrl: SITE_URL + localizedPathname({ pathname: "/sign-in", locale }),
      forgotPasswordUrl: SITE_URL + localizedPathname({ pathname: "/forgot-password", locale }),
    });
    expect(new URL(recovery.forgotPasswordUrl).search).toBe("");
  });

  test.each([undefined, "", "invalid", "javascript:alert(1)", "https://private:credential@example.com", "https://example.com/path", "https://example.com/?token=private", "https://example.com/#private"])(
    "does not invent a deployment link for an invalid or absent site URL", (siteUrl) => {
      expect(getAdministratorRecovery({ siteUrl, locale: DEFAULT_LOCALE })).toBeUndefined();
    },
  );

  test.each(["en", "es", "zh"])("renders safe diagnosis and native recovery affordances in %s", (locale) => {
    const copy = JSON.parse(readFileSync(new URL(`../ui/frontend/components/administrator-access.${locale}.json`, import.meta.url), "utf8"));
    const markup = renderToStaticMarkup(createElement(AdministratorAccess, {
      inspection: { status: "unknown", code: "schema-missing" }, siteUrl: SITE_URL, locale, onOpenGuide() {},
    }));
    expect(markup).toContain(copy.status.unknown);
    expect(markup).toContain(copy.diagnostics["schema-missing"]);
    expect(markup).toContain(copy.forgotPassword);
    expect(markup).toContain(copy.recoveryDetails);
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).toContain(`href="${getAdministratorRecovery({ siteUrl: SITE_URL, locale }).forgotPasswordUrl}"`);
    expect(markup).toContain('rel="noopener noreferrer"');
    expect(markup).not.toContain('type="password"');
  });

  test("keeps recovery unavailable without a configured application URL", () => {
    const markup = renderToStaticMarkup(createElement(AdministratorAccess, { locale: "en", onOpenGuide() {} }));
    expect(markup).toContain("NEXT_PUBLIC_SITE_URL");
    expect(markup).not.toContain('href="');
    expect(markup).not.toContain('type="password"');
  });
});
