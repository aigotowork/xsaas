import type { Locale, LOCALE_DESCRIPTORS } from "@xsaas/app/config/i18n/config.ts";
import type { MessageCatalog } from "@xsaas/app/generated/i18n/catalog.d.ts";

// Augment use-intl with our concrete locale union and message shape so that
// `useTranslations`/`getTranslations` namespaces and keys are type-checked and
// autocompleted against the authored resource-derived literal ICU declaration.
declare module "use-intl/core" {
  interface AppConfig {
    Locale: Locale | (typeof LOCALE_DESCRIPTORS)[Locale]["intlLocale"];
    Messages: MessageCatalog;
  }
}
