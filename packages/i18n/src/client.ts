"use client";

import { useContext, useMemo } from "react";
import { useTranslations } from "use-intl/react";
import type { createTranslator } from "use-intl/core";
import { bindMessages, type MessageModule } from "./message-functions";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { RouteLocaleContext } from "./route-locale-context";

interface RuntimeTranslationHook {
  (namespace: string): ReturnType<typeof createTranslator<Record<string, string>>>;
}

// Generated descriptors own namespace, key and ICU types. Keep this runtime bridge opaque so
// TypeScript never constructs the union of every catalog translator to bind one descriptor.
const useRuntimeTranslations = useTranslations as RuntimeTranslationHook;

// The one client-side translation seam. Every client component reads its hooks here, so
// `project/client-translations-under-client-namespace` can track the binding from one module.
export { useFormatter, useTranslations } from "use-intl/react";

/** @aiPurpose Return the URL locale even when Intl uses a regional or script-specific tag. @aiUsage Navigation and locale adapters consume this registered route identity. */
export function useLocale(): Locale {
  const locale = useContext(RouteLocaleContext);
  if (!locale) {
    throw new Error("useLocale requires AppIntlProvider");
  }
  return locale;
}

/** @aiPurpose Bind generated client message properties to the nearest scoped provider. @aiUsage Pass a generated Client namespace descriptor; provider supply is checked separately. */
export function useMessages<Functions>(module: MessageModule<Functions, `Client.${string}`>): Functions {
  const translator = useRuntimeTranslations(module.namespace);
  return useMemo(() => bindMessages<Functions>(translator), [translator]);
}
