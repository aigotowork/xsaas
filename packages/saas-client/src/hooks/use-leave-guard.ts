/** @aiPurpose Protect CMS drafts during link navigation without replacing the browser unload guard. */
"use client";

import { useCallback, useEffect, useRef } from "react";
import { App } from "antd";

import useBeforeUnload from "@xsaas/saas-client/hooks/use-before-unload.ts";

/** @aiPurpose Confirm dirty-editor link navigation in the admin theme. @aiUsage Supply localized confirmation labels; reload and close retain native beforeunload protection. */
export function useLeaveGuard({ enabled, message, confirmTitle, confirmLabel, cancelLabel, ignoreLink }: LeaveGuardOptions) {
  const { modal } = App.useApp();
  const acceptedUnload = useRef(false);
  const shouldWarnBeforeUnload = useCallback(() => {
    if (acceptedUnload.current) {
      acceptedUnload.current = false;
      return false;
    }
    return enabled();
  }, [enabled]);
  useBeforeUnload(shouldWarnBeforeUnload);

  useEffect(() => {
    let confirmation: ReturnType<typeof modal.confirm> | null = null;
    let pending = false;
    let disposed = false;

    function handleClick(event: MouseEvent) {
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement) || !enabled()) {
        return;
      }
      const href = anchor.href;
      if (ignoreLink?.(anchor)) {
        return;
      }
      if (!shouldGuardLinkClick({
        button: event.button,
        hasModifierKey: event.metaKey || event.ctrlKey || event.shiftKey || event.altKey,
        defaultPrevented: event.defaultPrevented,
        target: anchor.getAttribute("target"),
        hasDownload: anchor.hasAttribute("download"),
        href,
        currentHref: window.location.href,
      })) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (pending) {
        return;
      }
      pending = true;
      confirmation = modal.confirm({
        title: confirmTitle,
        content: message,
        okText: confirmLabel,
        cancelText: cancelLabel,
        cancelButtonProps: { "aria-label": cancelLabel },
        autoFocusButton: "cancel",
        onOk: () => {
          if (disposed) {
            return;
          }
          // Resume the original anchor target, including non-App Router endpoints, with one accepted unload.
          acceptedUnload.current = true;
          try {
            window.location.assign(href);
          } catch (error) {
            acceptedUnload.current = false;
            throw error;
          }
        },
        afterClose: () => {
          pending = false;
          confirmation = null;
        },
      });
    }

    window.addEventListener("click", handleClick, { capture: true });
    return () => {
      disposed = true;
      window.removeEventListener("click", handleClick, { capture: true });
      confirmation?.destroy();
    };
  }, [enabled, message, confirmTitle, confirmLabel, cancelLabel, modal, ignoreLink]);
}

/**
 * Whether a link click would soft-navigate away from this page. New tabs, downloads, and other
 * origins leave this page open or go through `beforeunload`, so they are not asked about here.
 */
export function shouldGuardLinkClick(click: LinkClick): boolean {
  if (click.defaultPrevented || click.button !== 0 || click.hasModifierKey || click.hasDownload) {
    return false;
  }

  if (click.target && click.target !== "_self") {
    return false;
  }

  const next = new URL(click.href, click.currentHref);
  const current = new URL(click.currentHref);

  return (
    next.origin === current.origin &&
    (next.pathname !== current.pathname || next.search !== current.search)
  );
}

interface LinkClick {
  button: number;
  hasModifierKey: boolean;
  defaultPrevented: boolean;
  target: string | null;
  hasDownload: boolean;
  href: string;
  currentHref: string;
}

interface LeaveGuardOptions {
  ignoreLink?: (link: HTMLAnchorElement) => boolean;
  enabled: () => boolean;
  message: string;
  confirmTitle: string;
  confirmLabel: string;
  cancelLabel: string;
}
