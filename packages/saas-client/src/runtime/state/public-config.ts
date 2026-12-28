/** @aiPurpose Reuse a bounded-freshness public configuration snapshot within a browser tab. */
import { create } from "zustand";
import { combine } from "zustand/middleware";

import type { PublicConfig } from "@xsaas/app/config/contracts.ts";

// Reuse nearby navigations for one minute; the next navigation or tab return revalidates.
export const PUBLIC_CONFIG_FRESHNESS_MS = 60_000;
let publicConfigRead: { controller: AbortController; promise: Promise<void> } | null = null;

interface PublicAuthFeatureState {
  isLoaded: boolean;
  isGoogleSSOEnabled: boolean;
  isTurnstileEnabled: boolean;
  turnstileSiteKey: string | null;
}

export const usePublicConfigStore = create(
  combine(
    {
      publicConfig: null as PublicConfig | null,
      lastFetchedAt: null as number | null,
    },
    (set) => ({
      setPublicConfig: (publicConfig: PublicConfig) => {
        publicConfigRead?.controller.abort();
        publicConfigRead = null;
        set({ publicConfig, lastFetchedAt: Date.now() });
      },
    }),
  ),
);

/** @aiPurpose Revalidate expired public UI flags once per tab. @aiUsage Call on navigation or tab return; failures retain the snapshot and allow the next event to retry. */
export async function refreshPublicConfig() {
  const { lastFetchedAt } = usePublicConfigStore.getState();
  if (lastFetchedAt !== null && Date.now() >= lastFetchedAt && Date.now() - lastFetchedAt < PUBLIC_CONFIG_FRESHNESS_MS) {
    return;
  }
  if (publicConfigRead) {
    return publicConfigRead.promise;
  }

  const pending = { controller: new AbortController(), promise: Promise.resolve() };
  publicConfigRead = pending;
  pending.promise = (async () => {
    try {
      const { browserHttpClient } = await import("@xsaas/saas-client/runtime/browser-http-client.ts");
      pending.controller.signal.throwIfAborted();
      const config = await browserHttpClient.getPublicConfig({}, { signal: pending.controller.signal });
      if (!pending.controller.signal.aborted && publicConfigRead === pending) {
        publicConfigRead = null;
        usePublicConfigStore.getState().setPublicConfig(config);
      }
    } catch {
      // Keep the previous view without extending freshness; server operations read durable flags.
    } finally {
      if (publicConfigRead === pending) {
        publicConfigRead = null;
      }
    }
  })();
  return pending.promise;
}

export function getPublicAuthFeatureState(publicConfig: PublicConfig | null): PublicAuthFeatureState {
  if (!publicConfig) {
    return {
      isLoaded: false,
      isGoogleSSOEnabled: false,
      isTurnstileEnabled: false,
      turnstileSiteKey: null,
    };
  }

  return {
    isLoaded: true,
    isGoogleSSOEnabled: publicConfig.isGoogleSSOEnabled,
    isTurnstileEnabled: publicConfig.isTurnstileEnabled,
    turnstileSiteKey: publicConfig.turnstileSiteKey,
  };
}

export function usePublicAuthFeatureState() {
  const publicConfig = usePublicConfigStore((store) => store.publicConfig);

  return getPublicAuthFeatureState(publicConfig);
}
