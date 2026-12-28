"use client";

import { useCallback, useEffect, useRef } from "react";
import { useBlocker } from "react-router";
import useBeforeUnload from "@xsaas/saas-client/hooks/use-before-unload.ts";
import { shouldGuardLinkClick } from "@xsaas/saas-client/hooks/use-leave-guard.ts";

/** Internal links, query changes and history use the data router; document exits retain native protection. */
export function useLibraryDraftGuard({ enabled, message }: { enabled: boolean; message: string }) {
  const accepted = useRef(false);
  const allowed = useRef(false);
  const handled = useRef<string | null>(null);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !allowed.current && enabled &&
    (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search));
  useEffect(() => {
    if (blocker.state !== "blocked") {
      handled.current = null;
      return;
    }
    if (handled.current === blocker.location.key) {
      return;
    }
    handled.current = blocker.location.key;
    if (window.confirm(message)) {
      blocker.proceed();
    } else {
      blocker.reset();
    }
  }, [blocker, message]);
  const warnBeforeUnload = useCallback(() => {
    if (accepted.current) {
      accepted.current = false;
      return false;
    }
    return !allowed.current && enabled;
  }, [enabled]);
  useBeforeUnload(warnBeforeUnload, message);
  useEffect(() => {
    function guardLink(event: MouseEvent) {
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (anchor instanceof HTMLAnchorElement && anchor.dataset.clientWorkspaceLink === "true") {
        return;
      }
      if (!enabled || !(anchor instanceof HTMLAnchorElement) || !shouldGuardLinkClick({ button: event.button, hasModifierKey: event.metaKey || event.ctrlKey || event.shiftKey || event.altKey, defaultPrevented: event.defaultPrevented, target: anchor.getAttribute("target"), hasDownload: anchor.hasAttribute("download"), href: anchor.href, currentHref: window.location.href })) {
        return;
      }
      if (!window.confirm(message)) {
        event.preventDefault();
        event.stopPropagation();
      } else {
        accepted.current = true;
      }
    }
    window.addEventListener("click", guardLink, { capture: true });
    return () => window.removeEventListener("click", guardLink, { capture: true });
  }, [enabled, message]);
  return { allowNavigation: () => { allowed.current = true; } };
}
