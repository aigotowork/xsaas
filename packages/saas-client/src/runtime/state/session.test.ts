import { afterEach, describe, expect, test, vi } from "vitest";

import type { SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";

vi.mock("server-only", () => ({}));

const { useSessionStore } = await import("./session");

const initialState = useSessionStore.getInitialState();

describe("session store hydration", () => {
  afterEach(() => {
    useSessionStore.setState(initialState, true);
    vi.useRealTimers();
  });

  test("hydrates a server session without leaving the client in a loading state", () => {
    vi.useFakeTimers();
    const now = new Date("2026-05-29T12:00:00.000Z");
    vi.setSystemTime(now);

    const session = createSession({ now });

    useSessionStore.getState().hydrateSessionFromServer(session);

    expect(useSessionStore.getState()).toMatchObject({
      session,
      isLoading: false,
      lastFetched: now,
      hasHydratedSessionFromServer: true,
    });
  });

  test("tracks client-fetched sessions separately from server-hydrated sessions", () => {
    const session = createSession({
      now: new Date("2026-05-29T12:00:00.000Z"),
    });

    useSessionStore.getState().setSession(session);

    expect(useSessionStore.getState()).toMatchObject({
      session,
      isLoading: false,
      hasHydratedSessionFromServer: false,
    });
  });

  test("clearing the session resets the server hydration marker", () => {
    const session = createSession({
      now: new Date("2026-05-29T12:00:00.000Z"),
    });

    useSessionStore.getState().hydrateSessionFromServer(session);
    useSessionStore.getState().clearSession();

    expect(useSessionStore.getState()).toMatchObject({
      session: null,
      sessionExit: null,
      isLoading: false,
      lastFetched: null,
      hasHydratedSessionFromServer: false,
    });
  });

  test("acknowledged sign-out publishes cleared identity and exit intent in one revision", () => {
    const session = createSession({ now: new Date("2026-05-29T12:00:00.000Z") });
    useSessionStore.getState().hydrateSessionFromServer(session);
    const revision = useSessionStore.getState().sessionRevision;
    const updates: ReturnType<typeof useSessionStore.getState>[] = [];
    const unsubscribe = useSessionStore.subscribe((state) => {
      updates.push(state);
    });
    try {
      useSessionStore.getState().clearSession({ reason: "sign-out" });
      expect(updates).toHaveLength(1);
      expect(updates[0]).toMatchObject({
        session: null,
        sessionExit: "sign-out",
        isLoading: false,
        lastFetched: null,
        hasHydratedSessionFromServer: false,
        sessionRevision: revision + 1,
      });
    } finally {
      unsubscribe();
    }
  });

  test.each(["setSession", "hydrateSessionFromServer"] as const)("anonymous updates retain exit intent until %s establishes a signed identity", (load) => {
    useSessionStore.getState().clearSession({ reason: "sign-out" });
    useSessionStore.getState().setSession(null);
    useSessionStore.getState().hydrateSessionFromServer(null);
    useSessionStore.getState().clearSession();
    expect(useSessionStore.getState()).toMatchObject({ session: null, sessionExit: "sign-out" });

    const session = createSession({ now: new Date("2026-05-29T12:00:00.000Z") });
    useSessionStore.getState()[load](session);
    expect(useSessionStore.getState()).toMatchObject({ session, sessionExit: null, isLoading: false });
    expect(initialState.sessionExit).toBeNull();
  });

  test("keeps client fetch orchestration out of session state", () => {
    expect(useSessionStore.getState()).not.toHaveProperty("fetchSession");
  });
});

function createSession({ now }: { now: Date }) {
  return {
    kind: "cookie" as const,
    id: "session-1",
    userId: "user-1",
    expiresAt: now.getTime() + 60_000,
    createdAt: now.getTime(),
    user: {
      id: "user-1",
      firstName: "Test",
      lastName: "User",
      email: "user@example.com",
      role: "user",
      emailVerified: false,
      emailVerifiedAt: null,
      avatar: null,
      preferredLocale: null,
      bannedAt: null,
      createdAt: now,
      updatedAt: now,
    },
  } satisfies SessionValidationResult;
}
