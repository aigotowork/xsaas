"use client";

import { IntlProvider } from "use-intl/react";

import { DEFAULT_TIME_ZONE, LOCALE_DESCRIPTORS, type Locale } from "@xsaas/app/config/i18n/config.ts";
import type { MessageTree } from "./message-catalogs";
import { messageErrorHandlers } from "./message-errors";
import { RouteLocaleContext } from "./route-locale-context";

/**
 * @aiPurpose Describe explicit locale/message supply.
 * @aiUsage Hosts and standalone React entrypoints pass the same props.
 */
export interface AppIntlProviderProps {
  locale: Locale;
  messages: MessageTree;
  children: React.ReactNode;
}

/**
 * @aiPurpose Supply app-selected locale messages to a pure React subtree in a browser or host render.
 * @aiUsage Pass the route locale and the scoped catalog loaded by getClientMessages; children use the shared i18n hooks.
 * @aiBehavior Nested providers replace message supply; the selected app owns descriptors and deterministic time zone.
 */
export function AppIntlProvider({ locale, messages, children }: AppIntlProviderProps) {
  const intlLocale = LOCALE_DESCRIPTORS[locale].intlLocale;
  const handlers = messageErrorHandlers(locale);
  return (
    <RouteLocaleContext value={locale}>
      <IntlProvider locale={intlLocale} messages={messages} timeZone={DEFAULT_TIME_ZONE} {...handlers}>
        {children}
      </IntlProvider>
    </RouteLocaleContext>
  );
}
