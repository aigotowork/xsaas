/** @aiPurpose Keep translation diagnostics structured and user fallbacks localized without interpolation data. */
import type { IntlConfig } from "use-intl/core";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { MESSAGE_FALLBACKS } from "@xsaas/app/generated/i18n/fallbacks.ts";

/** @aiPurpose Provide identical failure handling for server and client translators. @aiUsage Spread into createTranslator and IntlProvider configuration. */
export function messageErrorHandlers(locale: Locale): Pick<IntlConfig, "onError" | "getMessageFallback"> {
  return {
    // The fallback hook supplies the key; default error messages can contain interpolation data.
    onError() {},
    getMessageFallback({ error, key, namespace }) {
      console.error("i18n", { locale, namespace, key, code: error.code });
      return MESSAGE_FALLBACKS[locale];
    },
  };
}
