"use client";
import { clientAnalyticsConsentMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useId, useSyncExternalStore } from "react";

import type { PublicAnalyticsConfig } from "@xsaas/app/config/contracts.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { denyAnalyticsConsent, getAnalyticsConsentSnapshot, grantAnalyticsConsent, subscribeAnalyticsConsent, withdrawAnalyticsConsent, UNKNOWN_ANALYTICS_CONSENT } from "@xsaas/saas-server/modules/analytics/consent/index.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@xsaas/ui/components/overlays/popover.tsx";

export function AnalyticsPreferences({ config }: AnalyticsPreferencesProps) {
  const t = useMessages(clientAnalyticsConsentMessages);
  const titleId = useId();
  const consent = useSyncExternalStore(
    subscribeAnalyticsConsent,
    getAnalyticsConsentSnapshot,
    () => UNKNOWN_ANALYTICS_CONSENT,
  );

  if (!config.enabled && consent.status !== "granted") {
    return null;
  }

  return (
    <aside aria-label={t.preferences()} className="fixed bottom-4 left-4 z-40">
      <Popover>
        <PopoverTrigger render={<Button size="sm" variant="outline" />}>
          {t.preferences()}
        </PopoverTrigger>
        <PopoverContent align="start" side="top" aria-labelledby={titleId} className="flex max-w-full flex-col gap-3">
          <h2 id={titleId} className="text-sm font-medium">{t.title()}</h2>
          <p className="text-sm text-muted-foreground">{t.description()}</p>
          <p role="status" className="text-sm">{t.format(`status.${consent.status}`)}</p>
          {!config.enabled && <p className="text-sm text-muted-foreground">{t.unavailable()}</p>}
          {consent.status === "granted" ? (
            <Button onClick={withdrawAnalyticsConsent} variant="outline">{t.withdraw()}</Button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button onClick={denyAnalyticsConsent} variant="outline">{t.reject()}</Button>
              <Button onClick={grantAnalyticsConsent}>{t.allow()}</Button>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </aside>
  );
}

interface AnalyticsPreferencesProps {
  config: PublicAnalyticsConfig;
}
