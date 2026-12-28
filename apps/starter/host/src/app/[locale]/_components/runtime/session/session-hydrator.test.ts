import { afterEach, describe, expect, test, vi } from "vitest";

import type { UserRole } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import type { SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";

import { SessionHydrator, getSessionHydrationKey } from "./session-hydrator";

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();

  return {
    ...actual,
    useEffect: vi.fn(),
    useRef: vi.fn(() => ({ current: null })),
  };
});

interface CreateSessionOptions {
  role?: UserRole;
  emailVerified?: boolean;
  emailVerifiedAt?: Date | null;
  updatedAt?: Date;
}

const initialState = useSessionStore.getInitialState();

describe("SessionHydrator", () => {
  afterEach(() => {
    useSessionStore.setState(initialState, true);
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  test("does not hydrate the external session store during render", () => {
    const hydrateSessionFromServer = vi.fn();
    useSessionStore.setState({ hydrateSessionFromServer });

    void SessionHydrator({
      children: "Dashboard",
      session: createSession(),
    });

    expect(hydrateSessionFromServer).not.toHaveBeenCalled();
  });

  test("does not build the hydration key during render", () => {
    const stringify = vi.spyOn(JSON, "stringify");

    void SessionHydrator({
      children: "Dashboard",
      session: createSession(),
    });

    expect(stringify).not.toHaveBeenCalled();
  });

  test("uses the same hydration key for semantically identical session payloads", () => {
    expect(getSessionHydrationKey(createSession())).toBe(
      getSessionHydrationKey(createSession()),
    );
  });

  test("changes the hydration key when semantic session fields change", () => {
    const baseKey = getSessionHydrationKey(createSession());

    expect(getSessionHydrationKey(createSession({ role: "admin" }))).not.toBe(baseKey);
    expect(getSessionHydrationKey(createSession({
      emailVerified: true,
      emailVerifiedAt: new Date("2026-06-09T12:01:00.000Z"),
    }))).not.toBe(baseKey);
    expect(getSessionHydrationKey(createSession({
      updatedAt: new Date("2026-06-09T12:02:00.000Z"),
    }))).not.toBe(baseKey);
  });

  test("includes future session fields without hydrator-specific mapping", () => {
    const baseKey = getSessionHydrationKey(createSession());
    const sessionWithNewField = {
      ...createSession(),
      futureSessionVersionField: "enabled",
    } as SessionValidationResult;

    expect(getSessionHydrationKey(sessionWithNewField)).not.toBe(baseKey);
  });
});

function createSession({
  role = "user",
  emailVerified = false,
  emailVerifiedAt = null,
  updatedAt,
}: CreateSessionOptions = {}) {
  const now = new Date("2026-06-09T12:00:00.000Z");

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
      role,
      emailVerified,
      emailVerifiedAt,
      avatar: null,
      preferredLocale: null,
      bannedAt: null,
      createdAt: now,
      updatedAt: updatedAt ?? now,
    },
  } satisfies SessionValidationResult;
}
