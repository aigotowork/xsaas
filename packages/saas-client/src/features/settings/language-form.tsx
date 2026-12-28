"use client";
import { clientSettingsLanguageMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { ConfirmIcon as Check } from "@xsaas/ui/assets/families/icons/actions.ts";
import { LanguageIcon as Globe } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@xsaas/ui/components/overlays/dropdown-menu.tsx";
import { cn } from "@xsaas/ui/lib/utils.ts";
import { ENABLED_LOCALES, LOCALE_LABELS } from "@xsaas/app/config/i18n/config.ts";
import { LocaleFlag } from "@xsaas/saas-client/features/shared/preferences/locale-flag.tsx";
import { useChangeLocale } from "@xsaas/saas-client/hooks/useChangeLocale.ts";

/** @aiPurpose Persist the signed-in account language and enter its localized URL.
 * @aiUsage Render under AppIntlProvider with the live session store. */
export function LanguageForm() {
  const t = useMessages(clientSettingsLanguageMessages);
  const activeLocale = useLocale();
  const { changeLocale, isPending } = useChangeLocale();

  // Nothing to switch between when i18n is disabled (single active locale).
  if (ENABLED_LOCALES.length <= 1) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.cardTitle()}</CardTitle>
        <CardDescription>{t.cardDescription()}</CardDescription>
      </CardHeader>
      <CardContent>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                disabled={isPending}
                className="w-full justify-between sm:w-64"
              />
            }
          >
            <span className="flex items-center gap-2">
              <LocaleFlag locale={activeLocale} />
              {LOCALE_LABELS[activeLocale]}
            </span>
            <Globe className="h-4 w-4 opacity-60" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-[var(--anchor-width)]">
            {ENABLED_LOCALES.map((locale) => (
              <DropdownMenuItem
                key={locale}
                onClick={() => changeLocale(locale)}
                className="cursor-pointer justify-between gap-4"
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
      </CardContent>
    </Card>
  );
}
