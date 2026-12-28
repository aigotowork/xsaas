/** @aiPurpose Send password-manager discovery to the existing localized password-reset flow. */
import "server-only";

import type { NextRequest } from "next/server";

import { LOCALE_COOKIE_NAME } from "@xsaas/app/config/i18n/config.ts";
import { getChangePasswordPath } from "@xsaas/saas-server/modules/public-site/index.ts";

/** @aiPurpose Provide a temporary, locale-aware password-change destination. @aiUsage GET /.well-known/change-password; the existing reset flow handles signed-in and anonymous visitors. */
export function GET(request: NextRequest) {
  const location = getChangePasswordPath({
    pathname: new URL(request.url).pathname,
    cookieLocale: request.cookies.get(LOCALE_COOKIE_NAME)?.value,
    acceptLanguage: request.headers.get("accept-language"),
  });

  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      "Cache-Control": "no-store",
      Vary: "Cookie, Accept-Language",
    },
  });
}
