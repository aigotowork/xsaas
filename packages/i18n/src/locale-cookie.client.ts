"use client";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { setUserLocaleAction } from "@xsaas/app/generated/browser/preferences.ts";
import { buildLocaleCookieValue } from "./locale-cookie.ts";

interface EnterLocaleArgs {
  locale: Locale;
  /** The page to open, already under the selected locale's URL prefix. */
  href: string;
}

/** Record an explicit locale choice on this device. */
export function writeLocaleCookie(locale: Locale): void {
  document.cookie = buildLocaleCookieValue(locale);
}

/** Set the device preference before opening the document that supplies fresh root providers. */
export function enterLocale({ locale, href }: EnterLocaleArgs): void {
  writeLocaleCookie(locale);
  window.location.assign(href);
}

/** Persist account preference over cookie HTTP before enterLocale changes the device cookie. */
export async function persistUserLocale(locale: Locale): Promise<void> {
  const result = await setUserLocaleAction({ locale });
  if (result?.serverError) {
    throw new Error(result.serverError.message);
  }
  if (!result?.data?.success) {
    throw new Error("The locale preference was not saved.");
  }
}
