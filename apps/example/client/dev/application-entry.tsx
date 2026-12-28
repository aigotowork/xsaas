import { useEffect } from "react";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";
import { splitLocalePrefix } from "@xsaas/i18n/locale-prefix.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { ExampleClientApp } from "../src/app.tsx";
import { ExamplePublicationPreview } from "../src/preview.tsx";
import { ExampleAdminApp } from "../../admin/src/app.tsx";

/** Development origins reuse the production entries, including sign-in after Admin admission. */
export function ExampleDevelopmentEntry({ locale, messages }: { locale: Locale; messages: MessageTree }) {
  const { pathname } = splitLocalePrefix(window.location.pathname);
  useEffect(() => {
    if (pathname === "/admin/publications") {
      window.location.replace(localizedPathname({ pathname: "/library/preview", locale }) + window.location.search);
    }
  }, [pathname, locale]);
  if (pathname === "/admin/publications") {
    return null;
  }
  if (pathname === "/library/preview") {
    return <ExamplePublicationPreview locale={locale} messages={messages} />;
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return <ExampleAdminApp locale={locale} messages={messages} />;
  }
  return <ExampleClientApp locale={locale} messages={messages} />;
}
