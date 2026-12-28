/** @aiPurpose Reuse real catalogs with the selected Storybook locale instead of App Router request headers. */
import { DEFAULT_LOCALE, isKnownLocale, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages as getLocaleMessages, translateMessage as translateLocaleMessage } from "@xsaas/i18n/translator.ts";
import type { MessageModule } from "@xsaas/i18n/message-functions.ts";

/** @aiPurpose Resolve the preview's explicit document locale. @aiUsage Use only through the Storybook server-i18n alias. */
export async function getLocale(): Promise<Locale> {
  const locale = document.documentElement.lang;
  return isKnownLocale(locale) ? locale : DEFAULT_LOCALE;
}

/** @aiPurpose Bind the real generated messages for a server display component. @aiUsage An explicit locale overrides the preview selection. */
export async function getMessages<Functions>({ module, locale }: { module: MessageModule<Functions>; locale?: Locale }): Promise<Functions> {
  return getLocaleMessages({ module, locale: locale ?? await getLocale() });
}

/** @aiPurpose Format a real message without request scope. @aiUsage Preview components retain the production key/parameter contract. */
export async function translateMessage({ locale, ...message }: { locale?: Locale; key: string; params?: Record<string, string | number> }): Promise<string> {
  return translateLocaleMessage({ ...message, locale: locale ?? await getLocale() });
}

