"use client";

/** @aiPurpose Revalidate session revocation on focus without duplicating hydrated bootstrap work. */
import { useEffect } from "react";

import { useFetchSession } from "@xsaas/saas-client/hooks/use-fetch-session.ts";

// Let descendant hydration effects publish their authoritative snapshot before bootstrap.
const SESSION_INITIAL_SYNC_DELAY_MS = 30;

/** @aiPurpose Synchronize the tab session. @aiUsage Mount once in the root shell; shared reads survive consumer rerenders. */
export function SessionClientSync() {
  const fetchSession = useFetchSession();

  useEffect(() => {
    const initial = window.setTimeout(() => {
      void fetchSession({ reason: "initial" });
    }, SESSION_INITIAL_SYNC_DELAY_MS);

    function onVisible() {
      if (document.visibilityState === "visible") {
        void fetchSession({ reason: "visibility" });
      }
    }
    function onFocus() {
      void fetchSession({ reason: "focus" });
    }

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearTimeout(initial);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchSession]);

  return null;
}
