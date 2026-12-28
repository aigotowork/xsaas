import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { ANALYTICS_CONSENT_STORAGE_KEY, UNKNOWN_ANALYTICS_CONSENT, createAnalyticsConsentState, type AnalyticsConsentRecord, type AnalyticsConsentSnapshot } from "./state";

const MAX_TIMEOUT_MS = 2_147_483_647;
const state = createAnalyticsConsentState();
let subscribers = 0;
let initialized = false;
let storageUnavailable = false;
let expiryTimer: ReturnType<typeof setTimeout> | undefined;

export function getAnalyticsConsentSnapshot(): AnalyticsConsentSnapshot {
  if (typeof window === "undefined") {
    return UNKNOWN_ANALYTICS_CONSENT;
  }
  if (!initialized) {
    initialized = true;
    restoreStoredConsent();
  }
  state.expire({ now: Date.now() });
  return state.getSnapshot();
}

export function subscribeAnalyticsConsent(listener: (snapshot: AnalyticsConsentSnapshot) => void): () => void {
  const unsubscribe = state.subscribe(listener);
  let subscribed = true;
  subscribers += 1;
  if (subscribers === 1 && typeof window !== "undefined") {
    if (initialized) {
      restoreStoredConsent();
    } else {
      getAnalyticsConsentSnapshot();
    }
    window.addEventListener("storage", onStorageChange);
    scheduleExpiry();
  }
  return () => {
    if (!subscribed) {
      return;
    }
    subscribed = false;
    unsubscribe();
    subscribers -= 1;
    if (subscribers === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", onStorageChange);
      clearTimeout(expiryTimer);
    }
  };
}

export function grantAnalyticsConsent(): void {
  chooseConsent("granted");
}

export function denyAnalyticsConsent(): void {
  chooseConsent("denied");
}

export function withdrawAnalyticsConsent(): void {
  chooseConsent("denied");
}

function chooseConsent(status: AnalyticsConsentRecord["status"]): void {
  if (typeof window === "undefined" || getAnalyticsConsentSnapshot().status === status) {
    return;
  }
  // Notify before storage I/O so withdrawal stops active collectors synchronously.
  state.choose({ status, revision: createRandomId(), now: Date.now() });
  scheduleExpiry();
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, JSON.stringify(state.getRecord()));
  } catch {
    // Restricted storage still permits the current tab's explicit preference.
    storageUnavailable = true;
  }
}

function restoreStoredConsent(): void {
  if (storageUnavailable) {
    return;
  }
  try {
    state.restore({ value: window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY), now: Date.now() });
  } catch {
    state.restore({ value: null, now: Date.now() });
  }
}

function onStorageChange(event: StorageEvent): void {
  if (event.key === ANALYTICS_CONSENT_STORAGE_KEY || event.key === null) {
    state.restore({ value: event.newValue, now: Date.now() });
    scheduleExpiry();
  }
}

function scheduleExpiry(): void {
  clearTimeout(expiryTimer);
  const record = state.getRecord();
  if (!record || subscribers === 0) {
    return;
  }
  expiryTimer = setTimeout(() => {
    state.expire({ now: Date.now() });
    scheduleExpiry();
  }, Math.min(record.expiresAt - Date.now(), MAX_TIMEOUT_MS));
}
