/** @aiPurpose Present identity and account navigation without exposing a nonfunctional loading button. */
"use client"
import { clientSidebaruserMessages, clientThemeSwitchMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { VerifiedIcon as BadgeCheck } from "@xsaas/ui/assets/families/icons/feedback.ts";
import { NotificationIcon as Bell, BillingIcon as CreditCard, LanguageIcon as Globe, DarkModeIcon as Moon, LightModeIcon as Sun, DesktopIcon as Monitor } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { ConfirmIcon as Check, SignOutIcon as LogOut } from "@xsaas/ui/assets/families/icons/actions.ts";
import { ChooseIcon as ChevronsUpDown } from "@xsaas/ui/assets/families/icons/navigation.ts";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@xsaas/ui/components/data-display/avatar.tsx"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@xsaas/ui/components/overlays/dropdown-menu.tsx"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@xsaas/ui/components/navigation/sidebar.tsx"
import { Skeleton } from "@xsaas/ui/components/feedback/skeleton.tsx"
import { useSignOut } from "@xsaas/saas-client/hooks/use-sign-out.ts"
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx"
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts"
import { useTheme } from "next-themes"
import { useLocale, useMessages } from "@xsaas/i18n/client.ts"
import { cn } from "@xsaas/ui/lib/utils.ts"
import { ENABLED_LOCALES, LOCALE_LABELS } from "@xsaas/app/config/i18n/config.ts"
import { LocaleFlag } from "@xsaas/saas-client/features/shared/preferences/locale-flag.tsx"
import { useChangeLocale } from "@xsaas/saas-client/hooks/useChangeLocale.ts"
import type { SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts"
import { getInitials } from "@xsaas/saas-server/runtime/utils/formatting/name-initials.ts"

interface NavUserProps {
  session?: SessionValidationResult | null;
  billingEnabled?: boolean;
}

/** @aiPurpose Compose account, locale and theme commands. @aiUsage Supply the server session and billing flag inside SidebarProvider. */
export function NavUser({ session: sessionProp, billingEnabled = true }: NavUserProps) {
  const { session: storeSession, isLoading } = useSessionStore();
  const session = storeSession ?? sessionProp ?? null;
  const { signOut } = useSignOut();
  const { isMobile, setOpenMobile } = useSidebar()
  const router = useRouter()
  const { setTheme } = useTheme()
  const activeLocale = useLocale()
  const { changeLocale } = useChangeLocale()
  const t = useMessages(clientSidebaruserMessages)
  const tTheme = useMessages(clientThemeSwitchMessages)

  if (isLoading && !session) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            render={<div />}
            size="lg"
            className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground h-14"
          >
            <Skeleton className="h-8 w-8 rounded-lg" />
            <div className="grid flex-1 gap-0.5 text-left text-sm leading-tight">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-4 w-16" />
            </div>
            <Skeleton className="h-4 w-4 ml-auto" />
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    )
  }

  if (!session?.user) {
    return null;
  }

  const { user } = session;
  const displayName = user.firstName && user.lastName ? `${user.firstName} ${user.lastName}` : user.email;
  const initials = getInitials(displayName ?? "");

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground h-14"
              />
            }
          >
              <Avatar className="h-8 w-8 rounded-lg">
                <AvatarImage src={user.avatar ?? ''} alt={displayName ?? ''} />
                <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
              </Avatar>
              <div className="grid flex-1 gap-0.5 text-left text-sm leading-tight">
                <span className="font-semibold overflow-hidden text-ellipsis whitespace-nowrap">{displayName}</span>
                <span className="truncate text-xs text-muted-foreground">{user.email}</span>
              </div>
              <ChevronsUpDown className="ml-auto size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-[var(--anchor-width)] min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Avatar className="h-8 w-8 rounded-lg">
                  <AvatarImage src={user.avatar ?? ''} alt={displayName ?? ''} />
                  <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 gap-0.5 text-left text-sm leading-tight">
                  <span className="font-semibold">{displayName}</span>
                  <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuGroup>
              <DropdownMenuItem className="cursor-pointer" onClick={() => {
                setOpenMobile(false)
                router.push('/settings')
              }}>
                <BadgeCheck />
                {t.account()}
              </DropdownMenuItem>
              {billingEnabled && <DropdownMenuItem className="cursor-pointer" onClick={() => {
                setOpenMobile(false)
                router.push('/dashboard/billing')
              }}>
                <CreditCard />
                {t.billing()}
              </DropdownMenuItem>}
              <DropdownMenuItem className="cursor-pointer" onClick={() => {
                setOpenMobile(false)
                router.push('/notifications')
              }}>
                <Bell />
                {t.notifications()}
              </DropdownMenuItem>
            </DropdownMenuGroup>

            <DropdownMenuSeparator />

            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <Sun className="h-4 w-4" />
                {t.changeTheme()}
              </DropdownMenuSubTrigger>
              <DropdownMenuPortal>
                <DropdownMenuSubContent>
                  <DropdownMenuItem onClick={() => setTheme("system")}>
                    <Monitor className="h-4 w-4" />
                    {tTheme.system()}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setTheme("light")}>
                    <Sun className="h-4 w-4" />
                    {tTheme.light()}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setTheme("dark")}>
                    <Moon className="h-4 w-4" />
                    {tTheme.dark()}
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>

            {ENABLED_LOCALES.length > 1 && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Globe className="h-4 w-4" />
                  {t.changeLanguage()}
                </DropdownMenuSubTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuSubContent>
                    {ENABLED_LOCALES.map((locale) => (
                      <DropdownMenuItem
                        key={locale}
                        onClick={() => changeLocale(locale)}
                        className="justify-between gap-4"
                      >
                        <span className="flex items-center gap-2">
                          <LocaleFlag locale={locale} />
                          {LOCALE_LABELS[locale]}
                        </span>
                        <Check
                          className={cn(
                            "h-4 w-4",
                            locale === activeLocale ? "opacity-100" : "opacity-0"
                          )}
                        />
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuPortal>
              </DropdownMenuSub>
            )}

            <DropdownMenuSeparator />

            <DropdownMenuItem
              onClick={() => {
                setOpenMobile(false)
                void signOut()
              }}
              className="cursor-pointer text-red-600 dark:text-red-400 focus:text-red-600 dark:focus:text-red-400"
            >
              <LogOut />
              {t.logOut()}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
