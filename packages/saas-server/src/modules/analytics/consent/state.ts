/** @aiPurpose Restore bounded explicit consent and publish immutable revision snapshots. */
import { createStore } from "zustand/vanilla";

import type { AnalyticsConsent } from "../contracts";

export const ANALYTICS_CONSENT_STORAGE_KEY = "analytics_consent_v1";
export const ANALYTICS_CONSENT_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
const RECORD_MAX_LENGTH = 512;
const REVISION_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

export const UNKNOWN_ANALYTICS_CONSENT: AnalyticsConsentSnapshot = Object.freeze({ status: "unknown", revision: null });

export function createAnalyticsConsentState() {
  const store = createStore<AnalyticsConsentSnapshot>(() => UNKNOWN_ANALYTICS_CONSENT);
  let record: AnalyticsConsentRecord | null = null;

  function publish(next: AnalyticsConsentRecord | null): void {
    record = next ? Object.freeze(next) : null;
    const current = store.getState();
    const nextSnapshot = next ? { status: next.status, revision: next.revision } : UNKNOWN_ANALYTICS_CONSENT;
    if (current.status !== nextSnapshot.status || current.revision !== nextSnapshot.revision) {
      store.setState(Object.freeze(nextSnapshot), true);
    }
  }

  return {
    getSnapshot: store.getState,
    getRecord: () => record,
    subscribe: store.subscribe,
    restore: ({ value, now }: { value: string | null; now: number }) => {
      publish(restoreAnalyticsConsent({ value, now }));
    },
    choose: ({ status, revision, now }: { status: AnalyticsConsentRecord["status"]; revision: string; now: number }) => {
      if (record && record.expiresAt > now && record.status === status) {
        return;
      }
      publish(restoreAnalyticsConsent({ value: JSON.stringify({ version: 1, status, revision, expiresAt: now + ANALYTICS_CONSENT_MAX_AGE_MS }), now }));
    },
    expire: ({ now }: { now: number }) => {
      if (record && record.expiresAt <= now) {
        publish(null);
      }
    },
  };
}

export function restoreAnalyticsConsent({ value, now }: { value: string | null; now: number }): AnalyticsConsentRecord | null {
  if (!value || value.length > RECORD_MAX_LENGTH || !Number.isSafeInteger(now) || now < 0) {
    return null;
  }
  try {
    const record: unknown = JSON.parse(value);
    if (!hasConsentChoice(record)) {
      return null;
    }
    const expiresAt = readConsentExpiry({ value: "expiresAt" in record ? record.expiresAt : undefined, now });
    return expiresAt === null ? null : { version: 1, status: record.status, revision: record.revision, expiresAt };
  } catch {
    return null;
  }
}

function hasConsentChoice(record: unknown): record is Pick<AnalyticsConsentRecord, "version" | "status" | "revision"> {
  return typeof record === "object" && record !== null && "version" in record && record.version === 1
    && "status" in record && (record.status === "granted" || record.status === "denied")
    && "revision" in record && typeof record.revision === "string" && REVISION_PATTERN.test(record.revision);
}

function readConsentExpiry({ value, now }: { value: unknown; now: number }): number | null {
  if (typeof value !== "number" || !Number.isSafeInteger(value)
    || value <= now || value > now + ANALYTICS_CONSENT_MAX_AGE_MS) {
    return null;
  }
  return value;
}

export interface AnalyticsConsentSnapshot {
  readonly status: AnalyticsConsent;
  readonly revision: string | null;
}

export interface AnalyticsConsentRecord extends AnalyticsConsentSnapshot {
  version: 1;
  status: Exclude<AnalyticsConsent, "unknown">;
  revision: string;
  expiresAt: number;
}
