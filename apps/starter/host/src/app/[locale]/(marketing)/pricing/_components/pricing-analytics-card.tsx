/** @aiPurpose Observe actual public offer visibility and explicit selection without owning a Google tag. */
"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { Card } from "@xsaas/ui/components/data-display/card.tsx";
import { reportBrowserItem, subscribeBrowserAnalyticsReady, type BrowserAnalyticsItem } from "@xsaas/saas-server/modules/analytics/browser/index.ts";

/**
 * @aiPurpose Preserve the pricing card while reporting only validated purchasable public catalog facts.
 * @aiUsage Server callers pass a validated item or null; only marked native selection links count.
 */
export function PricingAnalyticsCard({ analytics, children }: { analytics: BrowserAnalyticsItem | null; children: ReactNode }) {
  const element = useRef<HTMLDivElement>(null);
  const reportedExposure = useRef<string | null>(null);

  useEffect(() => {
    const card = element.current;
    if (!analytics || !card || typeof IntersectionObserver === "undefined") {
      return;
    }
    const exposureKey = JSON.stringify(analytics.params);
    let visible = false;
    const reportVisibleOffer = () => {
      if (reportedExposure.current !== exposureKey && visible && card.isConnected
        && document.visibilityState === "visible" && card.getClientRects().length > 0
        && reportBrowserItem({ name: "view_item_list", item: analytics })) {
        reportedExposure.current = exposureKey;
      }
    };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === card) {
          visible = entry.isIntersecting && entry.intersectionRect.width > 0 && entry.intersectionRect.height > 0;
        }
      }
      reportVisibleOffer();
    });
    observer.observe(card);
    const unsubscribe = subscribeBrowserAnalyticsReady(reportVisibleOffer);
    document.addEventListener("visibilitychange", reportVisibleOffer);
    return () => {
      observer.disconnect();
      unsubscribe();
      document.removeEventListener("visibilitychange", reportVisibleOffer);
    };
  }, [analytics]);

  function selectOffer(event: MouseEvent<HTMLDivElement>) {
    if (!analytics || !event.nativeEvent.isTrusted || event.button !== 0 || event.defaultPrevented) {
      return;
    }
    const control = event.target instanceof Element ? event.target.closest("[data-analytics-select-item]") : null;
    if (!(control instanceof HTMLAnchorElement) || !event.currentTarget.contains(control)
      || control.closest("[inert], [aria-disabled='true']")) {
      return;
    }
    reportBrowserItem({ name: "select_item", item: analytics });
  }

  return (
    <Card ref={element} className="relative flex h-full flex-col overflow-hidden" onClickCapture={selectOffer}>
      {children}
    </Card>
  );
}
