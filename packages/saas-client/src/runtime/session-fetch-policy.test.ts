import { describe, expect, test } from "vitest";

import { SESSION_FETCH_REASON_POLICIES, shouldFetchSession } from "./session-fetch-policy";

describe("session fetch policy", () => {
  test("declares passive boundary revalidation behavior in one policy map", () => {
    expect(SESSION_FETCH_REASON_POLICIES.focus).toEqual({
      passive: true,
      showLoading: false,
      refreshOnBoundaryChange: true,
    });
    expect(SESSION_FETCH_REASON_POLICIES.visibility).toEqual({
      passive: true,
      showLoading: false,
      refreshOnBoundaryChange: true,
    });
  });

  test("skips redundant initial sync after server hydration", () => {
    expect(shouldFetchSession({
      hasHydratedSessionFromServer: true,
      hasLoadedSession: true,
      hasSessionCookie: false,
      lastFetched: new Date("2026-06-01T11:09:18.000Z"),
      reason: "initial",
    })).toBe(false);
  });

  test("skips initial sync for anonymous visits without a session-present cookie", () => {
    expect(shouldFetchSession({
      hasHydratedSessionFromServer: false,
      hasLoadedSession: false,
      hasSessionCookie: false,
      lastFetched: null,
      reason: "initial",
    })).toBe(false);
  });

  test("fetches after a session mutation even when the current session is fresh", () => {
    expect(shouldFetchSession({
      hasHydratedSessionFromServer: true,
      hasLoadedSession: true,
      hasSessionCookie: false,
      lastFetched: new Date("2026-06-01T11:09:18.000Z"),
      reason: "mutation",
    })).toBe(true);
  });

  test("skips focus revalidation for anonymous visits without a session-present cookie", () => {
    expect(shouldFetchSession({
      hasHydratedSessionFromServer: false,
      hasLoadedSession: false,
      hasSessionCookie: false,
      lastFetched: new Date("2026-06-01T11:09:18.000Z"),
      reason: "focus",
    })).toBe(false);
  });

  test("skips visibility revalidation for anonymous visits without a session-present cookie", () => {
    expect(shouldFetchSession({
      hasHydratedSessionFromServer: false,
      hasLoadedSession: false,
      hasSessionCookie: false,
      lastFetched: new Date("2026-06-01T11:09:18.000Z"),
      reason: "visibility",
    })).toBe(false);
  });

  test("fetches passive revalidation for server-hydrated sessions without a session-present cookie", () => {
    expect(shouldFetchSession({
      hasHydratedSessionFromServer: true,
      hasLoadedSession: true,
      hasSessionCookie: false,
      lastFetched: new Date("2026-06-01T11:09:18.000Z"),
      reason: "focus",
    })).toBe(true);
  });

  test.each([null, new Date("2026-06-01T11:09:18.000Z")])("requires workspace bootstrap despite missing hint and prior fetch %s", (lastFetched) => {
    expect(shouldFetchSession({
      hasHydratedSessionFromServer: false, hasLoadedSession: false, hasSessionCookie: false, lastFetched, reason: "workspace",
    })).toBe(true);
  });

  test.each(["focus", "visibility"] as const)("checks HTTP-loaded identity revocation on %s without hydration or hint", (reason) => {
    expect(shouldFetchSession({
      hasHydratedSessionFromServer: false, hasLoadedSession: true, hasSessionCookie: false,
      lastFetched: new Date("2026-06-01T11:09:18.000Z"), reason,
    })).toBe(true);
  });
});
