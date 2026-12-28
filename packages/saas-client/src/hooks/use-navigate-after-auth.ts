"use client";

import { useLocale } from "@xsaas/i18n/client.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { enterLocale, writeLocaleCookie } from "@xsaas/i18n/locale-cookie.client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { resolvePostAuthTarget } from "@xsaas/i18n/routing/post-auth-target.ts";

interface NavigateAfterAuthArgs {
  redirectPath?: string;
  documentOrigin?: string;
  /** The stored preference the sign-in action returned; `null` or absent changes nothing. */
  preferredLocale?: Locale | null;
}

// Stay in the current document when it owns the target so the success toast remains visible.
export function useNavigateAfterAuth(): (args?: NavigateAfterAuthArgs) => void {
  const router = useRouter();
  const activeLocale = useLocale();

  return ({ redirectPath, documentOrigin, preferredLocale }: NavigateAfterAuthArgs = {}) => {
    const { href, switchToLocale, cookieLocale } = resolvePostAuthTarget({
      redirectPath,
      activeLocale,
      preferredLocale,
    });

    const destination = documentOrigin ? new URL(href, documentOrigin).href : href;
    // A new locale needs a new document; the toast was in the old language anyway, so losing it
    // costs nothing. The auth action already returned, so the cookie write is safe here.
    if (switchToLocale) {
      enterLocale({ locale: switchToLocale, href: destination });
      return;
    }

    if (cookieLocale) {
      writeLocaleCookie(cookieLocale);
    }

    if (documentOrigin) {
      window.location.assign(destination);
      return;
    }

    router.refresh();
    router.push(href);
  };
}
