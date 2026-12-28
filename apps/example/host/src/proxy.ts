import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALE_HEADER_NAME } from "../../config/i18n/config.ts";
import { decideLocaleRoute } from "@xsaas/i18n/routing/middleware.ts";

/** Reuse canonical locale decisions; this application serves one explicit default locale. */
export default function proxy(request: NextRequest) {
  const decision = decideLocaleRoute({ pathname: request.nextUrl.pathname, search: request.nextUrl.search, cookieLocale: null, acceptLanguage: null });
  const headers = new Headers(request.headers);
  headers.set(LOCALE_HEADER_NAME, DEFAULT_LOCALE);
  if (decision?.type === "redirect") {
    return NextResponse.redirect(new URL(decision.location, request.url));
  }
  if (decision?.type === "rewrite") {
    return NextResponse.rewrite(new URL(decision.location, request.url), { request: { headers } });
  }
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/((?!api|_next|_vercel).*)"] };

