"use client";

import NextLink from "next/link";
import { usePathname as useNextPathname, useRouter as useNextRouter } from "next/navigation";
import { type ComponentProps, type Ref, forwardRef, useMemo } from "react";

import { useLocale } from "@xsaas/i18n/client.ts";
import { stripLocalePrefix } from "@xsaas/i18n/locale-prefix.ts";
import { localizeHref } from "@xsaas/i18n/routing/localize-href.ts";

// Locale changes use the shared client useChangeLocale hook, so no `locale` prop here.
// A string-only `href`: a `UrlObject` would skip `localizeHref` and lose the locale prefix.
type LocalizedLinkProps = Omit<ComponentProps<typeof NextLink>, "href" | "locale" | "ref"> & {
  href: string;
};

function LocalizedLink({ href, ...rest }: LocalizedLinkProps, ref: Ref<HTMLAnchorElement>) {
  const locale = useLocale();
  const localizedHref = localizeHref({ href, locale });

  return <NextLink {...rest} ref={ref} href={localizedHref} />;
}

/**
 * @aiPurpose Localize a host framework link.
 * @aiUsage Pass a string href under an AppIntlProvider and let the host router navigate.
 */
export const Link = forwardRef(LocalizedLink);

/**
 * @aiPurpose Read the host route without its locale prefix.
 * @aiUsage Use inside the Vinext host; standalone SPA screens use their owning router.
 */
export function usePathname(): string {
  const pathname = useNextPathname();

  return useMemo(
    () => (pathname ? stripLocalePrefix(pathname) ?? pathname : pathname),
    [pathname],
  );
}

type AppRouter = ReturnType<typeof useNextRouter>;

/**
 * @aiPurpose Localize host push, replace and prefetch.
 * @aiUsage Call inside the Vinext host under AppIntlProvider.
 */
export function useRouter(): AppRouter {
  const router = useNextRouter();
  const locale = useLocale();

  return useMemo(
    () => ({
      ...router,
      push: (href, options) => router.push(localizeHref({ href, locale }), options),
      replace: (href, options) => router.replace(localizeHref({ href, locale }), options),
      prefetch: (href, options) => router.prefetch(localizeHref({ href, locale }), options),
    }),
    [locale, router],
  );
}
