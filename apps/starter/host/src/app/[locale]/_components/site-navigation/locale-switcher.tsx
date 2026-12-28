"use client"
import { clientLocaleSwitcherMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { LanguageIcon as Globe } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { ConfirmIcon as Check } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts"

import { Button } from "@xsaas/ui/components/actions/button.tsx"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@xsaas/ui/components/overlays/dropdown-menu.tsx"
import { cn } from "@xsaas/ui/lib/utils.ts"
import { ENABLED_LOCALES, LOCALE_LABELS } from "@xsaas/app/config/i18n/config.ts"
import { useChangeLocale } from "@xsaas/saas-client/hooks/useChangeLocale.ts"
import { LocaleFlag } from "@xsaas/saas-client/features/shared/preferences/locale-flag.tsx"

interface LocaleSwitcherProps {
  className?: string
}

export default function LocaleSwitcher({ className }: LocaleSwitcherProps) {
  const t = useMessages(clientLocaleSwitcherMessages)
  const activeLocale = useLocale()
  const { changeLocale, isPending } = useChangeLocale()

  // Nothing to switch between when i18n is disabled (single active locale).
  if (ENABLED_LOCALES.length <= 1) {
    return null
  }

  return (
    // Wrap in a single inline-flex element. When the menu opens, Base UI injects focus-guard <span>s as
    // siblings of the trigger; kept inside this wrapper they stay out of the parent's layout. Otherwise, in a
    // `space-x-*` row (the navbar), the trigger stops being the last child and gains a margin, shifting the row.
    <span className="inline-flex">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="icon"
              className={className}
              disabled={isPending}
            />
          }
        >
          <Globe className="size-5" />
          <span className="sr-only">{t.change()}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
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
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  )
}
