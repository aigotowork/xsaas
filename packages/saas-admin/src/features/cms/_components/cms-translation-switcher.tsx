/** @aiPurpose Present translation siblings and creation controls without owning their mutations. */
"use client";
import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Button, Checkbox, Space, Tag } from "antd";
import { WarningIcon as AlertTriangle } from "@xsaas/ui/assets/families/icons/feedback.ts";
import { LanguageIcon as Globe } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { AddIcon as Plus } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { getPathname } from "@xsaas/saas-client/runtime/navigation.tsx";
import { LocaleFlag } from "@xsaas/saas-client/features/shared/preferences/locale-flag.tsx";
import { ENABLED_LOCALES, LOCALE_LABELS, type Locale } from "@xsaas/app/config/i18n/config.ts";

/** @aiPurpose Switch or create an entry or tag translation. @aiUsage The owning editor supplies sibling URLs, creation, and AI preference state. */
export function CmsTranslationSwitcher<Sibling extends { locale: Locale; isStale?: boolean }>({
  currentLocale, siblings, hrefForSibling, onCreate, isExecuting, aiEnabled, onAiEnabledChange, onNavigateSibling,
}: CmsTranslationSwitcherProps<Sibling>) {
  const t = useMessages(clientAdminCmsMessages);
  const uiLocale = useLocale();
  const siblingByLocale = new Map(siblings.map((sibling) => [sibling.locale, sibling]));
  if (ENABLED_LOCALES.length <= 1) {
    return null;
  }

  return (
    <Space wrap>
      <Space><Globe size={16} />{t.translations()}</Space>
      {ENABLED_LOCALES.map((locale) => {
        const label = <><LocaleFlag locale={locale} /> {LOCALE_LABELS[locale]}</>;
        if (locale === currentLocale) {
          return <Tag key={locale} color="processing">{label} · {t.editing()}</Tag>;
        }
        const sibling = siblingByLocale.get(locale);
        if (sibling) {
          const isStale = sibling.isStale === true;
          return (
            <Button
              key={locale}
              size="small"
              data-cms-workspace-link={onNavigateSibling ? "" : undefined}
              href={getPathname({ href: hrefForSibling(sibling), locale: uiLocale })}
              onClick={(event) => {
                if (onNavigateSibling && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                  event.preventDefault();
                  onNavigateSibling(sibling);
                }
              }}
              title={isStale ? t.translationStaleTitle( { language: LOCALE_LABELS[locale] }) : t.translationEditTitle( { language: LOCALE_LABELS[locale] })}
              icon={isStale ? <AlertTriangle size={14} /> : undefined}
            >{label}</Button>
          );
        }
        return (
          <Button
            key={locale}
            size="small"
            disabled={isExecuting}
            loading={isExecuting}
            icon={<Plus size={14} />}
            onClick={() => onCreate(locale)}
            title={t.translationCreateTitle( { language: LOCALE_LABELS[locale] })}
          >{label}</Button>
        );
      })}
      <Checkbox checked={aiEnabled} onChange={(event) => onAiEnabledChange(event.target.checked)}>{t.autoTranslate()}</Checkbox>
    </Space>
  );
}

interface CmsTranslationSwitcherProps<Sibling extends { locale: Locale; isStale?: boolean }> {
  currentLocale: Locale;
  siblings: Sibling[];
  hrefForSibling: (sibling: Sibling) => string;
  onCreate: (targetLocale: Locale) => void;
  onNavigateSibling?: (sibling: Sibling) => void;
  isExecuting: boolean;
  aiEnabled: boolean;
  onAiEnabledChange: (enabled: boolean) => void;
}
