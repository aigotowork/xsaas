import { createTranslator } from "use-intl/core";
import type { Messages, NamespaceKeys, NestedKeyOf } from "use-intl/core";

import { DEFAULT_TIME_ZONE, LOCALE_DESCRIPTORS, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { loadMessageNamespaces } from "./message-catalogs";
import { bindMessages, type MessageModule } from "./message-functions";
import { messageErrorHandlers } from "./message-errors";
import type { StaticMetadataNamespace } from "@xsaas/app/generated/i18n/catalog.d.ts";

export type { StaticMetadataNamespace } from "@xsaas/app/generated/i18n/catalog.d.ts";

/** Every namespace of the catalog — for helpers that take a namespace as a parameter. */
export type TranslatorNamespace = NamespaceKeys<Messages, NestedKeyOf<Messages>>;

type RuntimeTranslator = ReturnType<typeof createTranslator<Record<string, string>>>;
const translators = new Map<string, Promise<RuntimeTranslator>>();

// Only inert, app-selected messages are cached; request locale is always an explicit input.
function translatorFor({ locale, namespace }: { locale: Locale; namespace?: string }): Promise<RuntimeTranslator> {
  const key = JSON.stringify([locale, namespace ?? null]);
  const pending = translators.get(key);
  if (pending) {
    return pending;
  }
  const loaded = loadMessageNamespaces({ locale, namespaces: [namespace ?? ""] }).then((messages) =>
    createTranslator({ locale: LOCALE_DESCRIPTORS[locale].intlLocale, messages, namespace, timeZone: DEFAULT_TIME_ZONE, ...messageErrorHandlers(locale) }) as RuntimeTranslator,
  ).catch((error: unknown) => {
    translators.delete(key);
    throw error;
  });
  translators.set(key, loaded);
  return loaded;
}

// The one server translator. It needs no request context, so it also works outside the App Router
// — the Hono API and the MCP server are plain Worker handlers, where `cookies()` and `headers()`
// throw, so the saas-vinext request adapter cannot run.
export async function getTranslator<
  NestedKey extends TranslatorNamespace = never,
>({ locale, namespace }: { locale: Locale; namespace?: NestedKey }) {
  // The memo accepts runtime namespace strings; restore the caller's exact ICU contract here.
  // Pinned to `createTranslator`'s own return type: the underlying `_Translator` is marked private
  // in use-intl, so naming it directly would let a minor upgrade rename it and break the build.
  return (await translatorFor({ locale, namespace })) as ReturnType<
    typeof createTranslator<Messages, NestedKey>
  >;
}

/** @aiPurpose Read generated message properties with an explicit locale outside request scope. @aiUsage Pass a payload-free descriptor from generated/messages. */
export async function getMessages<Functions>({ locale, module }: {
  locale: Locale;
  module: MessageModule<Functions>;
}): Promise<Functions> {
  const translator = await translatorFor({ locale, namespace: module.namespace });
  return bindMessages<Functions>(translator);
}

/** @aiPurpose Format static metadata without instantiating a union of namespace translators. @aiUsage Pass a generated namespace with literal title and description messages. */
export async function getStaticMetadata({ locale, namespace }: {
  locale: Locale;
  namespace: StaticMetadataNamespace;
}): Promise<{ title: string; description: string }> {
  const translator = await translatorFor({ locale, namespace });
  const format = translator;
  return { title: format("title"), description: format("description") };
}

/** Format one serialized runtime key; typed error producers own its parameter contract. */
export async function translateMessage({ locale, key, params }: {
  locale: Locale;
  key: string;
  params?: Record<string, string | number>;
}): Promise<string> {
  const boundary = key.lastIndexOf(".");
  const namespace = boundary < 0 ? undefined : key.slice(0, boundary);
  const translator = await translatorFor({ locale, namespace });
  const format = translator;
  return format(boundary < 0 ? key : key.slice(boundary + 1), params);
}
