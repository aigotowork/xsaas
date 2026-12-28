"use client";
import { clientNavMessages } from "@xsaas/app/generated/i18n/messages.ts";


// Client component on purpose: a Suspense fallback must not suspend, and resolving its one string
// on the server would force `SiteShell` to be async. `useTranslations` reads the locale from
// AppIntlProvider, so it neither suspends nor touches `headers()`.
import { MenuIcon as Menu } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

import { NavigationActionSkeleton, NavigationLinksSkeleton, NavigationShell } from "@xsaas/app/host/src/app/[locale]/_components/site-navigation/navigation-shell.tsx";

export function NavigationWithCmsLinksFallback() {
  const tNav = useMessages(clientNavMessages);

  return (
    <NavigationShell>
      <div className="hidden md:flex md:items-center md:space-x-6">
        <div className="flex items-baseline space-x-4">
          <NavigationLinksSkeleton />
        </div>
        <NavigationActionSkeleton />
      </div>

      <div className="md:hidden flex items-center">
        <div className="inline-flex size-12 items-center justify-center rounded-md">
          <Menu className="w-9 h-9" />
          <span className="sr-only">{tNav.loadingMenu()}</span>
        </div>
      </div>
    </NavigationShell>
  );
}
