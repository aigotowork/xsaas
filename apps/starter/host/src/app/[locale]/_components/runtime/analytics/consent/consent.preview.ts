/** @aiPurpose Isolate the production consent store between browser scenarios without replacing its behavior. */
import { ANALYTICS_CONSENT_STORAGE_KEY } from "@xsaas/saas-server/modules/analytics/consent/index.ts";

/** @aiPurpose Start from unknown consent and restore the host record on teardown. @aiUsage Dispatch the native storage event to notify an already-mounted consent subscriber. */
export function resetConsent() {
  const previous = localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY);
  localStorage.removeItem(ANALYTICS_CONSENT_STORAGE_KEY);
  window.dispatchEvent(new StorageEvent("storage", { key: ANALYTICS_CONSENT_STORAGE_KEY, newValue: null }));
  return () => {
    if (previous === null) {
      localStorage.removeItem(ANALYTICS_CONSENT_STORAGE_KEY);
    } else {
      localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, previous);
    }
    window.dispatchEvent(new StorageEvent("storage", { key: ANALYTICS_CONSENT_STORAGE_KEY, newValue: previous }));
  };
}
