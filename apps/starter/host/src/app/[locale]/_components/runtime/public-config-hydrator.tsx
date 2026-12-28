"use client";

/** @aiPurpose Revalidate tab-local public configuration independently of cached public HTML. */
import { useEffect } from "react";

import { refreshPublicConfig } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { usePathname } from "@xsaas/saas-vinext/i18n/navigation.ts";

/** @aiPurpose Keep public UI flags reasonably fresh. @aiUsage Mount once in the root shell; navigation and tab return share one bounded-freshness read. */
export function PublicConfigHydrator() {
  const pathname = usePathname();

  useEffect(() => {
    void refreshPublicConfig();

    function onVisible() {
      if (document.visibilityState === "visible") {
        void refreshPublicConfig();
      }
    }
    function onFocus() {
      void refreshPublicConfig();
    }

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [pathname]);

  return null;
}
