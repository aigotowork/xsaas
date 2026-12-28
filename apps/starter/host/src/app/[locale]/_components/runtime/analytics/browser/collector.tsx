/** @aiPurpose Observe committed Vinext navigation and synchronously reconcile consent without rendering UI. */
"use client";

import { useEffect, useRef } from "react";
import { useLocale } from "@xsaas/i18n/client.ts";
import { usePathname } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { subscribeAnalyticsConsent } from "@xsaas/saas-server/modules/analytics/consent/index.ts";
import { connectBrowserAnalyticsReporter } from "@xsaas/saas-server/modules/analytics/browser/index.ts";
import { usePublicConfigStore } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { createBrowserCollector } from "./collector-runtime";

/**
 * @aiPurpose Collect consented committed pages, declared CTAs and public catalog interactions from one root shell.
 * @aiUsage Mount once below AppIntlProvider; configuration and consent default to no tag and no pings.
 */
export function AnalyticsCollector() {
  const pathname = usePathname();
  const locale = useLocale();
  const runtime = useRef<ReturnType<typeof createBrowserCollector> | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    const collector = runtime.current ??= createBrowserCollector();
    const disconnectReporter = connectBrowserAnalyticsReporter(collector.reportItem);
    collector.setRoute({ pathname, locale });
    const unsubscribeConsent = subscribeAnalyticsConsent(collector.reconcile);
    const unsubscribeConfig = usePublicConfigStore.subscribe(collector.reconcile);
    const unsubscribeSession = useSessionStore.subscribe(collector.reconcile);
    // Capture observes native activation before the application router prevents an anchor's default.
    document.addEventListener("click", collector.click, true);
    return () => {
      mounted.current = false;
      unsubscribeConsent();
      unsubscribeConfig();
      unsubscribeSession();
      disconnectReporter();
      document.removeEventListener("click", collector.click, true);
      queueMicrotask(() => {
        if (!mounted.current) {
          collector.stop();
          runtime.current = null;
        }
      });
    };
  }, [pathname, locale]);

  return null;
}
