/** @aiPurpose Confirm internal editor navigation through React Router and retain the existing external/unload guard. */
"use client";
import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useCallback, useEffect, useRef } from "react";
import { useBlocker } from "react-router";
import { App } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useLeaveGuard } from "@xsaas/saas-client/hooks/use-leave-guard.ts";

/** @aiPurpose Coordinate one internal confirmation with native external and unload protection. @aiUsage Supply the form's dirty predicate; accepted saves bypass it before navigating. External links retain native page navigation. */
export function useWorkspaceLeaveGuard({ enabled }: { enabled: () => boolean }) {
  const t = useMessages(clientAdminCmsMessages);
  const { modal } = App.useApp();
  const ignoreLink = useCallback((link: HTMLAnchorElement) => {
    const url = new URL(link.href, window.location.href);
    const isRouterOwned = link.hasAttribute("data-cms-workspace-link") || link.dataset.clientWorkspaceLink === "true";
    return isRouterOwned && url.origin === window.location.origin;
  }, []);
  useLeaveGuard({ enabled, ignoreLink, message: t.unsavedChanges(), confirmTitle: t.confirmTitle(), confirmLabel: t.leaveEditor(), cancelLabel: t.cancel() });
  const blocker = useBlocker(({ currentLocation, nextLocation }) => enabled() &&
    (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search));
  const blockerRef = useRef(blocker);
  blockerRef.current = blocker;

  useEffect(() => {
    if (blocker.state !== "blocked") {
      return;
    }
    const confirmation = modal.confirm({
      title: t.confirmTitle(), content: t.unsavedChanges(), okText: t.leaveEditor(), cancelText: t.cancel(),
      cancelButtonProps: { "aria-label": t.cancel() },
      autoFocusButton: "cancel",
      onOk: () => {
        if (blockerRef.current.state === "blocked") {
          blockerRef.current.proceed();
        }
      },
      onCancel: () => {
        if (blockerRef.current.state === "blocked") {
          blockerRef.current.reset();
        }
      },
    });
    return () => confirmation.destroy();
  }, [blocker.state, modal, t.format]);
}
