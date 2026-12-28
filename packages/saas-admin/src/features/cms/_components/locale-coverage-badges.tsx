/** @aiPurpose Show enabled translation coverage and the current row language. */
"use client";
import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { WarningIcon as AlertTriangle } from "@xsaas/ui/assets/families/icons/feedback.ts";
import { ConfirmIcon as Check } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

import { LocaleFlag } from "@xsaas/saas-client/features/shared/preferences/locale-flag.tsx";
import { Tag } from "antd";
import { ENABLED_LOCALES, LOCALE_LABELS, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { cn } from "@xsaas/ui/lib/utils.ts";

/** @aiPurpose Compare present translations across enabled locales. @aiUsage Supply group-wide locale coverage, independent of list pagination. */
export function LocaleCoverageBadges({
  translatedLocales,
  currentLocale,
  className,
}: LocaleCoverageBadgesProps) {
  const t = useMessages(clientAdminCmsMessages);
  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)}>
      {ENABLED_LOCALES.map((locale) => {
        const isTranslated = translatedLocales.has(locale);
        const isCurrent = locale === currentLocale;

        return (
          <Tag
            key={locale}
            color={isCurrent ? "processing" : isTranslated ? "success" : "warning"}
            title={t.coverageTitle( {
              language: LOCALE_LABELS[locale],
              status: isCurrent ? t.currentTranslation() : isTranslated ? t.translated() : t.missingTranslation(),
            })}
            className={cn(
              "gap-1 px-1.5 py-0.5 text-xs font-bold uppercase leading-none",
              isCurrent
                ? "border-primary"
                : isTranslated
                ? "border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-300"
                : "border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-300"
            )}
          >
            <LocaleFlag locale={locale} />
            {locale}
            {isCurrent ? <span className="normal-case">{t.current()}</span> : null}
            {isTranslated ? (
              <Check className="h-3 w-3" />
            ) : (
              <>
                <AlertTriangle className="h-3 w-3" />
                <span className="normal-case">{t.missing()}</span>
              </>
            )}
          </Tag>
        );
      })}
    </div>
  );
}

interface LocaleCoverageBadgesProps {
  translatedLocales: Set<Locale>;
  currentLocale?: string;
  className?: string;
}
