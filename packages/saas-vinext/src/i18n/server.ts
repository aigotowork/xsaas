import "server-only";

import { cache } from "react";
import type { createTranslator } from "use-intl/core";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getUserLocale } from "./locale.ts";
import { translateMessage as translateLocaleMessage, getTranslator, type TranslatorNamespace, getMessages as getLocaleMessages } from "@xsaas/i18n/translator.ts";

import type { MessageModule } from "@xsaas/i18n/message-functions.ts";

// Only the App Router has this request scope. Shared services pass an explicit locale to
// @xsaas/i18n/translator.ts; API/MCP handlers cannot read framework cookies or headers.

type RequestTranslator<NestedKey extends TranslatorNamespace = never> = Awaited<
  ReturnType<typeof getTranslator<NestedKey>>
>;

interface RuntimeTranslatorFactory {
  (options: { locale: Locale; namespace?: string }): Promise<
    ReturnType<typeof createTranslator<Record<string, string>>>
  >;
}

// Public overloads retain ICU contracts; the implementation only forwards runtime namespace data.
const getRuntimeTranslator = getTranslator as RuntimeTranslatorFactory;

/**
 * The locale of the current request, memoized per render. `getUserLocale()` holds the precedence,
 * so a page and a direct caller such as an email sender cannot disagree.
 */
export const getLocale: () => Promise<Locale> = cache(() => getUserLocale());

/** @aiPurpose Resolve request locale before binding generated message properties. @aiUsage Signed-in App Router components and actions may omit locale. */
export async function getMessages<Functions>({ module, locale }: {
  module: MessageModule<Functions>;
  locale?: Locale;
}): Promise<Functions> {
  return getLocaleMessages({ module, locale: locale ?? await getLocale() });
}

/** A translator over the whole catalog, for a key built at runtime. */
export function getTranslations(): Promise<RequestTranslator>;
/** A translator bound to one namespace, in the locale of the current request. */
export function getTranslations<NestedKey extends TranslatorNamespace>(
  namespace: NestedKey,
): Promise<RequestTranslator<NestedKey>>;
/** The same, in an explicit locale — for a response whose language the caller chose. */
export function getTranslations<NestedKey extends TranslatorNamespace>(options: {
  locale?: Locale;
  namespace?: NestedKey;
}): Promise<RequestTranslator<NestedKey>>;
export async function getTranslations(
  namespaceOrOptions?: string | { locale?: Locale; namespace?: string },
): Promise<ReturnType<typeof createTranslator<Record<string, string>>>> {
  const options =
    typeof namespaceOrOptions === "string"
      ? { namespace: namespaceOrOptions }
      : (namespaceOrOptions ?? {});

  return getRuntimeTranslator({
    locale: options.locale ?? (await getLocale()),
    namespace: options.namespace,
  });
}

/** Format a runtime error key in the current request without loading the whole catalog. */
export async function translateMessage({ locale, ...message }: {
  locale?: Locale;
  key: string;
  params?: Record<string, string | number>;
}): Promise<string> {
  return translateLocaleMessage({ ...message, locale: locale ?? await getLocale() });
}
