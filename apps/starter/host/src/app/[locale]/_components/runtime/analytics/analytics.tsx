/** @aiPurpose Compose the single browser collector with the consent owner's preferences interface. */
"use client";

import { usePublicConfigStore } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { AnalyticsPreferences } from "./consent/preferences";
import { AnalyticsCollector } from "./browser/collector";

/**
 * @aiPurpose Mount analytics collection and revocable preferences once in RootShell.
 * @aiUsage Render inside the root internationalization and theme providers.
 */
export function Analytics() {
  const config = usePublicConfigStore((state) => state.publicConfig?.analytics);
  return (
    <>
      <AnalyticsCollector />
      {config && <AnalyticsPreferences config={config} />}
    </>
  );
}
