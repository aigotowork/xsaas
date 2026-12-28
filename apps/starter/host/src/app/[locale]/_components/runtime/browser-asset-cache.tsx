/** @aiPurpose Register production static-resource caching after the page has loaded. */
"use client";

import { useEffect } from "react";

import {
  BROWSER_ASSET_WORKER_PATH,
  BROWSER_ASSET_WARM_MESSAGE,
  selectBrowserAssetWarmUrls,
} from "@xsaas/saas-client/runtime/assets/policy.ts";

/** @aiPurpose Enable immutable asset reuse. @aiUsage Mount once in the root shell; registration never blocks rendering or navigation. */
export function BrowserAssetCache() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !window.isSecureContext || !("serviceWorker" in navigator)) {
      return;
    }

    let disposed = false;
    let ready = false;
    let warmed = false;

    function warmObservedAssets() {
      const controller = navigator.serviceWorker.controller;
      if (disposed || !ready || warmed || !controller
        || new URL(controller.scriptURL).origin !== window.location.origin
        || new URL(controller.scriptURL).pathname !== BROWSER_ASSET_WORKER_PATH) {
        return;
      }
      const urls = selectBrowserAssetWarmUrls({
        urls: performance.getEntriesByType("resource").map((entry) => entry.name),
        origin: window.location.origin,
      });
      warmed = true;
      if (urls.length > 0) {
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- ServiceWorker has no targetOrigin argument; the receiver verifies origin and source.
        controller.postMessage({ type: BROWSER_ASSET_WARM_MESSAGE, urls });
      }
    }

    function register() {
      void navigator.serviceWorker.register(BROWSER_ASSET_WORKER_PATH, {
        scope: "/",
        updateViaCache: "none",
      }).then(() => navigator.serviceWorker.ready).then(() => {
        ready = true;
        warmObservedAssets();
      }).catch((error: unknown) => {
        console.warn("Browser asset worker registration failed", error);
      });
    }

    navigator.serviceWorker.addEventListener("controllerchange", warmObservedAssets);
    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
    }
    return () => {
      disposed = true;
      window.removeEventListener("load", register);
      navigator.serviceWorker.removeEventListener("controllerchange", warmObservedAssets);
    };
  }, []);

  return null;
}
