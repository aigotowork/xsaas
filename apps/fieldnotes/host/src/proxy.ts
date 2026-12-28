import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE_NAME, LOCALE_HEADER_NAME } from "../../config/i18n/config.ts";
import { decideLocaleRoute } from "@xsaas/i18n/routing/middleware.ts";
import { resolveRequestLocale } from "@xsaas/i18n/routing/resolve-locale.ts";

export default function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const cookieLocale = request.cookies.get(LOCALE_COOKIE_NAME)?.value ?? null;
  const acceptLanguage = request.headers.get("accept-language");
  const decision = decideLocaleRoute({ pathname, search: request.nextUrl.search, cookieLocale, acceptLanguage });
  const headers = new Headers(request.headers);
  headers.set(LOCALE_HEADER_NAME, resolveRequestLocale({ pathname, cookieLocale, acceptLanguage }).locale);
  if (decision?.type === "redirect") {
    return NextResponse.redirect(new URL(decision.location, request.url));
  }
  if (decision?.type === "rewrite") {
    return NextResponse.rewrite(new URL(decision.location, request.url), { request: { headers } });
  }
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/((?!api|_next|_vercel|icon.svg).*)"] };
