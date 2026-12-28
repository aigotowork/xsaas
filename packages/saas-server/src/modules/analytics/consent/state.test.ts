import { describe, expect, test } from "vitest";

import { ANALYTICS_CONSENT_MAX_AGE_MS, UNKNOWN_ANALYTICS_CONSENT, createAnalyticsConsentState, restoreAnalyticsConsent } from "./state";

const NOW = 1_700_000_000_000;
const GRANTED = { version: 1, status: "granted", revision: "grant-1", expiresAt: NOW + ANALYTICS_CONSENT_MAX_AGE_MS };

describe("analytics consent", () => {
  test("starts unknown with a stable snapshot, and restores only an explicit choice", () => {
    const state = createAnalyticsConsentState();
    expect(state.getSnapshot()).toBe(UNKNOWN_ANALYTICS_CONSENT);
    expect(state.getRecord()).toBeNull();
    state.restore({ value: JSON.stringify(GRANTED), now: NOW });
    expect(state.getSnapshot()).toEqual({ status: "granted", revision: "grant-1" });
  });

  test.each([
    null, "", "{", "null", "true", JSON.stringify("granted"),
    JSON.stringify({ ...GRANTED, version: 2 }),
    JSON.stringify({ ...GRANTED, status: "unknown" }),
    JSON.stringify({ ...GRANTED, revision: "" }),
    JSON.stringify({ ...GRANTED, revision: "x".repeat(101) }),
    JSON.stringify({ ...GRANTED, revision: "private/id" }),
    JSON.stringify({ ...GRANTED, expiresAt: NOW }),
    JSON.stringify({ ...GRANTED, expiresAt: NOW + ANALYTICS_CONSENT_MAX_AGE_MS + 1 }),
    JSON.stringify({ ...GRANTED, expiresAt: String(GRANTED.expiresAt) }),
    "x".repeat(513),
  ])("missing, malformed or stale persistence is unknown: %s", (value) => {
    expect(restoreAnalyticsConsent({ value, now: NOW })).toBeNull();
  });

  test.each([NaN, Infinity, -1, NOW + 0.5])("rejects invalid clock input %s", (now) => {
    expect(restoreAnalyticsConsent({ value: JSON.stringify(GRANTED), now })).toBeNull();
  });

  test("grant → withdrawal → grant rotates revisions and notifies synchronously", () => {
    const state = createAnalyticsConsentState();
    const seen: string[] = [];
    const unsubscribe = state.subscribe((snapshot) => seen.push(`${snapshot.status}:${snapshot.revision}`));
    state.choose({ status: "granted", revision: "grant-1", now: NOW });
    state.choose({ status: "denied", revision: "withdraw-2", now: NOW + 1 });
    expect(state.getSnapshot()).toEqual({ status: "denied", revision: "withdraw-2" });
    expect(seen).toEqual(["granted:grant-1", "denied:withdraw-2"]);
    state.choose({ status: "granted", revision: "grant-3", now: NOW + 2 });
    expect(state.getRecord()?.expiresAt).toBe(NOW + 2 + ANALYTICS_CONSENT_MAX_AGE_MS);
    unsubscribe();
    state.choose({ status: "denied", revision: "withdraw-4", now: NOW + 3 });
    expect(seen).toHaveLength(3);
  });

  test("repeated selection or restore preserves the snapshot and does not extend permission", () => {
    const state = createAnalyticsConsentState();
    state.choose({ status: "granted", revision: "grant-1", now: NOW });
    const first = state.getSnapshot();
    state.choose({ status: "granted", revision: "ignored-2", now: NOW + 1 });
    state.restore({ value: JSON.stringify(GRANTED), now: NOW + 2 });
    expect(state.getSnapshot()).toBe(first);
    expect(state.getRecord()?.expiresAt).toBe(GRANTED.expiresAt);
  });

  test("cross-tab withdrawal, removal and expiry invalidate the current grant", () => {
    const state = createAnalyticsConsentState();
    state.restore({ value: JSON.stringify(GRANTED), now: NOW });
    state.restore({ value: JSON.stringify({ ...GRANTED, status: "denied", revision: "withdraw-2" }), now: NOW });
    expect(state.getSnapshot().status).toBe("denied");
    state.restore({ value: null, now: NOW });
    expect(state.getSnapshot()).toBe(UNKNOWN_ANALYTICS_CONSENT);
    state.restore({ value: JSON.stringify(GRANTED), now: NOW });
    state.expire({ now: GRANTED.expiresAt - 1 });
    expect(state.getSnapshot().status).toBe("granted");
    state.expire({ now: GRANTED.expiresAt });
    expect(state.getSnapshot()).toBe(UNKNOWN_ANALYTICS_CONSENT);
    expect(state.getRecord()).toBeNull();
  });
});
