"use client"
import { clientCommonMessages, clientNavMessages } from "@xsaas/app/generated/i18n/messages.ts";


import type { Route } from 'next'
import type { MouseEventHandler } from "react"
import { useMessages } from "@xsaas/i18n/client.ts"
import { MenuIcon as Menu } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { Button, buttonVariants } from "@xsaas/ui/components/actions/button.tsx"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@xsaas/ui/components/overlays/sheet.tsx"
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts"
import { cn } from "@xsaas/ui/lib/utils.ts"
import { useNavStore } from "@xsaas/saas-client/runtime/state/nav.ts"
import { Skeleton } from "@xsaas/ui/components/feedback/skeleton.tsx"
import {
  NavigationActionSkeleton,
  NavigationLinksSkeleton,
  NavigationShell,
} from "@xsaas/app/host/src/app/[locale]/_components/site-navigation/navigation-shell.tsx"
import { DOCS_BASE_PATH } from "@xsaas/saas-server/modules/cms/navigation/docs-config.ts"
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts"
import { Link, usePathname } from "@xsaas/saas-vinext/i18n/navigation.ts"
import LocaleSwitcher from "@xsaas/app/host/src/app/[locale]/_components/site-navigation/locale-switcher.tsx"
import { useNavigateAfterClose } from "@xsaas/saas-client/hooks/use-navigate-after-close.ts"

type NavItem = {
  labelKey: "home" | "pricing" | "blog" | "docs" | "settings" | "dashboard" | "adminPanel";
  href: Route;
}

interface NavigationProps {
  hasBlogPosts: boolean;
  hasDocsPages: boolean;
}

interface ActionButtonsProps {
  onNavigate?: MouseEventHandler<HTMLAnchorElement>;
}

const ActionButtons = ({ onNavigate }: ActionButtonsProps) => {
  const t = useMessages(clientNavMessages)
  const { session, isLoading } = useSessionStore()

  if (isLoading) {
    return <NavigationActionSkeleton />
  }

  if (session) {
    return null;
  }

  return (
    <Link
      href="/sign-in"
      prefetch={false}
      className={buttonVariants()}
      onClick={onNavigate}
    >
      {t.signIn()}
    </Link>
  )
}

export function Navigation({
  hasBlogPosts,
  hasDocsPages,
}: NavigationProps) {
  const t = useMessages(clientNavMessages)
  const tCommon = useMessages(clientCommonMessages);
  const { session, isLoading } = useSessionStore()
  const { isOpen, setIsOpen } = useNavStore()
  const pathname = usePathname()
  const { onNavigate, onOpenChangeComplete } = useNavigateAfterClose(() => setIsOpen(false))
  const isAdmin = session?.user?.role === ROLES_ENUM.ADMIN

  const docsPath = DOCS_BASE_PATH as Route

  const navItems: NavItem[] = [
    { labelKey: "home", href: "/" },
    { labelKey: "pricing", href: "/pricing" },
    ...(hasBlogPosts ? [{ labelKey: "blog", href: "/blog" }] as NavItem[] : []),
    ...(hasDocsPages ? [{ labelKey: "docs", href: docsPath }] as NavItem[] : []),
    ...(session ? [
      { labelKey: "settings", href: "/settings" },
      { labelKey: "dashboard", href: "/dashboard" },
    ] as NavItem[] : []),
    ...(isAdmin ? [{ labelKey: "adminPanel", href: "/admin" }] as NavItem[] : [])
  ]

  const isActiveLink = (itemHref: string) => {
    if (itemHref === "/") {
      return pathname === "/"
    }
    return pathname === itemHref || pathname.startsWith(`${itemHref}/`)
  }

  return (
    <NavigationShell>
      <div className="hidden md:flex md:items-center md:space-x-6">
        <div className="flex items-baseline space-x-4">
          {isLoading ? (
            <NavigationLinksSkeleton />
          ) : (
            navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className={cn(
                    "text-muted-foreground hover:text-foreground no-underline px-3 h-16 flex items-center text-sm font-medium transition-colors relative",
                    isActiveLink(item.href) && "text-foreground after:absolute after:left-0 after:bottom-0 after:h-0.5 after:w-full after:bg-foreground"
                  )}
                >
                  {t.format(item.labelKey)}
                </Link>
            ))
          )}
        </div>
        <LocaleSwitcher />
        <ActionButtons />
      </div>
      <div className="md:hidden flex items-center">
        <Sheet
          open={isOpen}
          onOpenChange={setIsOpen}
          onOpenChangeComplete={onOpenChangeComplete}
        >
          <SheetTrigger
            render={<Button variant="ghost" size="icon" className="p-6" />}
          >
              <Menu className="w-9 h-9" />
              <span className="sr-only">{t.openMenu()}</span>
          </SheetTrigger>
          <SheetContent closeLabel={tCommon.close()} side="right" className="w-60 sm:w-75">
            <SheetTitle className="sr-only">{t.openMenu()}</SheetTitle>
            <div className="mt-6 flow-root">
              <div className="space-y-2">
                {isLoading ? (
                  <>
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                  </>
                ) : (
                  <>
                    {navItems.map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          prefetch={false}
                          className={cn(
                            "block px-3 py-2 text-base font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 no-underline transition-colors relative",
                            isActiveLink(item.href) && "text-foreground"
                          )}
                          onClick={onNavigate}
                        >
                          {t.format(item.labelKey)}
                        </Link>
                    ))}
                    <div className="flex items-center gap-3 px-3 pt-4">
                      <LocaleSwitcher />
                      <ActionButtons onNavigate={onNavigate} />
                    </div>
                  </>
                )}
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </NavigationShell>
  )
}
