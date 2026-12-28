/** @aiPurpose Verify served locales render correctly and explicit language choices persist. */
import { expect, test } from "vitest";

import { DEFAULT_LOCALE, ENABLED_LOCALES, LOCALE_COOKIE_NAME, LOCALE_LABELS } from "../../config/i18n/config";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { clickAppRole, expectAppPathname, expectAppRole, fetchAppPath, getAppCookie, loadAppFrame, navigateAppFrame } from "./app-frame";

test.each(ENABLED_LOCALES)("renders server and client copy in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const pathname = localizedPathname({ pathname: "/sign-in", locale });
  const response = await fetchAppPath(pathname, { headers: { accept: "text/html" } });

  expect(response.status).toBe(200);
  expect(await response.text()).toContain(`<html lang="${locale}"`);

  await loadAppFrame(pathname);
  await expectAppRole("heading", messages.Client.Auth.SignIn.heading, { exact: true });
  await expectAppRole("button", messages.Client.Auth.SignIn.signInWithPassword, { exact: true });
});

test.each(ENABLED_LOCALES)("negotiates the browser language for %s", async (locale) => {
  const response = await fetchAppPath("/blog", {
    headers: {
      accept: "text/html",
      "accept-language": new Intl.Locale(locale).maximize().toString(),
    },
    redirect: "manual",
  });

  if (locale === DEFAULT_LOCALE) {
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    return;
  }

  expect(response.status).toBeGreaterThanOrEqual(300);
  expect(response.status).toBeLessThan(400);
  const location = new URL(response.headers.get("location")!, "https://placeholder.invalid");
  expect(location.pathname).toBe(localizedPathname({ pathname: "/blog", locale }));
});

test.each(ENABLED_LOCALES.filter((locale) => locale !== DEFAULT_LOCALE))(
  "switches to %s and retains the choice on a later visit",
  async (locale) => {
    const [initial, target] = await Promise.all([loadCatalog(DEFAULT_LOCALE), loadCatalog(locale)]);
    const pathname = localizedPathname({ pathname: "/blog", locale });

    await loadAppFrame("/blog", { waitForNetworkIdle: true });
    await clickAppRole("button", initial.Client.LocaleSwitcher.change, { exact: true });
    await clickAppRole("menuitem", LOCALE_LABELS[locale], { exact: true });
    await expectAppPathname(pathname);
    await expectAppRole("heading", target.Blog.ListPage.title, { exact: true });
    expect(await getAppCookie(LOCALE_COOKIE_NAME)).toBe(locale);

    await navigateAppFrame("/blog");
    await expectAppPathname(pathname);
    await expectAppRole("heading", target.Blog.ListPage.title, { exact: true });

    await clickAppRole("button", target.Client.LocaleSwitcher.change, { exact: true });
    await clickAppRole("menuitem", LOCALE_LABELS[DEFAULT_LOCALE], { exact: true });
    await expectAppPathname("/blog");
    await expectAppRole("heading", initial.Blog.ListPage.title, { exact: true });
    expect(await getAppCookie(LOCALE_COOKIE_NAME)).toBe(DEFAULT_LOCALE);
  },
);
