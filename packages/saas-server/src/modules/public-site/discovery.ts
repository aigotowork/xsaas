/** @aiPurpose Derive safe public discovery documents and the existing localized password-reset destination. */
import "server-only";

import { parseSiteUrl } from "@xsaas/saas-server/modules/configuration/policy/site-origin.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { resolveRequestLocale } from "@xsaas/i18n/routing/resolve-locale.ts";
import { timestampString, emailString, z } from "@xsaas/saas-server/contracts/validation.ts";

/** @aiPurpose Publish only an unexpired, valid security contact document. @aiUsage Supply the fixed public configuration and the current time in milliseconds; null means unavailable. */
export function buildSecurityTxt({
  siteUrl,
  securityEmail,
  expires,
  now,
}: {
  siteUrl: string;
  securityEmail: string | null;
  expires: string;
  now: number;
}): string | null {
  const origin = parseSiteUrl(siteUrl);
  const expiresAt = Date.parse(expires);

  if (
    !origin || !Number.isFinite(now) || !Number.isFinite(expiresAt) || expiresAt <= now || expires !== expires.trim() ||
    !(z.string().check(timestampString())).safeParse(expires).success
  ) {
    return null;
  }

  // Date.parse normalizes impossible calendar dates such as February 30.
  const year = Number(expires.slice(0, 4));
  const month = Number(expires.slice(5, 7));
  const day = Number(expires.slice(8, 10));
  if (day > new Date(Date.UTC(year, month, 0)).getUTCDate()) {
    return null;
  }

  if (securityEmail !== null && (securityEmail !== securityEmail.trim() || !emailString().safeParse(securityEmail).success)) {
    return null;
  }

  const contact = securityEmail === null
    ? new URL("/feedback", origin).href
    : `mailto:${securityEmail}`;

  return [
    `Contact: ${contact}`,
    `Expires: ${new Date(expiresAt).toISOString()}`,
    `Canonical: ${new URL("/.well-known/security.txt", origin).href}`,
    `Policy: ${new URL("/security", origin).href}`,
    "",
  ].join("\n");
}

/** @aiPurpose Reuse locale negotiation for password-manager discovery. @aiUsage Pass request signals; the destination is the same reset flow linked by account settings. */
export function getChangePasswordPath({
  pathname,
  cookieLocale,
  acceptLanguage,
}: {
  pathname: string;
  cookieLocale: string | null | undefined;
  acceptLanguage: string | null;
}): string {
  const { locale } = resolveRequestLocale({ pathname, cookieLocale, acceptLanguage });

  return localizedPathname({ pathname: "/forgot-password", locale });
}

