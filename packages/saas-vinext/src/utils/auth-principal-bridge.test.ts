/** @aiPurpose Keep bearer identity outside request-memoized native browser sessions. */
import { beforeEach, describe, expect, test, vi } from "vitest";

import { SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import type { ApiKeyPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { createCurrentSessionReader, type CurrentSessionDependencies } from "@xsaas/saas-server/modules/identity/auth/index.ts";

const cookieStore = {
  get: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
  toString: () => `${SESSION_COOKIE_NAME}=signed-native-token`,
};

const cookiesMock = vi.fn(async () => cookieStore);
const getSessionMock = vi.fn();
const headersMock = vi.fn(async () => new Headers({ cookie: `${SESSION_COOKIE_NAME}=signed-native-token` }));
const cacheMemos = vi.hoisted((): Map<string, unknown>[] => []);

vi.mock("server-only", () => ({}));

vi.mock("next/headers", () => ({
  cookies: cookiesMock,
  headers: headersMock,
}));

// Mimics React's per-request memoization so the tests can prove the ALS lookup sits outside it:
// a memoized cookie session must never be handed to a bearer principal.
vi.mock("react", () => ({
  cache: (fn: (...args: unknown[]) => unknown) => {
    const results = new Map<string, unknown>();
    cacheMemos.push(results);

    return (...args: unknown[]) => {
      const key = JSON.stringify(args);
      if (!results.has(key)) {
        results.set(key, fn(...args));
      }
      return results.get(key);
    };
  },
}));

vi.mock("@xsaas/saas-server/composition/identity/auth.ts", () => ({ createApplicationAuth: () => ({ api: { getSession: getSessionMock } }) }));
vi.mock("@xsaas/saas-server/composition/identity/session.ts", () => ({
  createApplicationSessionWorkspaceSelection: () => ({ resolveSelectedWorkspace: async () => ({ teams: [], selectedTeam: undefined }) }),
  createApplicationCurrentSessionReader: ({ readCookieSession }: Pick<CurrentSessionDependencies, "readCookieSession">) => createCurrentSessionReader({ readCookieSession, touchUserLastActiveAt: touchUserLastActiveAtMock }),
}));

const touchUserLastActiveAtMock = vi.fn();

const { runWithPrincipal } = await import("@xsaas/saas-server/runtime/operation/principal.ts");
const { getCurrentSession: readCurrentSession } = await import("@xsaas/saas-vinext/utils/auth.ts");
const { runWithRequestReadScope } = await import("@xsaas/saas-cloudflare/runtime/request-read-scope.ts");

function buildPrincipal(overrides: Partial<ApiKeyPrincipal> = {}): ApiKeyPrincipal {
  return {
    kind: "api-key",
    userId: "user-key",
    user: {
      id: overrides.userId ?? "user-key", email: "agent@example.com", firstName: "Ada", lastName: "Lovelace",
      role: ROLES_ENUM.USER, avatar: null, emailVerified: true, emailVerifiedAt: new Date(),
      preferredLocale: null, createdAt: new Date(), updatedAt: new Date(), bannedAt: null,
    },
    teams: [],
    scopes: ["profile:read"],
    audience: { type: "personal" },
    keyId: "akey_1",
    ...overrides,
  };
}

function buildCookieSession(userId: string) {
  return {
    session: { id: "native-session", userId, createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) },
    user: { id: userId, email: "cookie@example.com", firstName: "Cookie", lastName: "User" },
  };
}

describe("getCurrentSession principal bridge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const memo of cacheMemos) {
      memo.clear();
    }
    getSessionMock.mockImplementation(async () => buildCookieSession("user-cookie"));
  });

  test("returns the ALS principal without reading cookies", async () => {
    const principal = buildPrincipal();

    const session = await runWithPrincipal(principal, () => getCurrentSession());

    expect(session?.userId).toBe("user-key");
    // Bearer identities have no browser session row, so storage fields are null — and the
    // kind says so outright rather than leaving callers to infer it from a null id.
    expect(session?.kind).toBe("bearer");
    expect(session?.id).toBeNull();
    expect(session?.expiresAt).toBeNull();
    expect(session?.user.initials).toBe("AL");
    expect(cookiesMock).not.toHaveBeenCalled();
    expect(headersMock).not.toHaveBeenCalled();
    expect(getSessionMock).not.toHaveBeenCalled();
  });

  test("never serves a memoized session across different principals", async () => {
    const first = await runWithPrincipal(
      buildPrincipal({ userId: "user-a", keyId: "akey_a" }),
      () => getCurrentSession(),
    );
    const second = await runWithPrincipal(
      buildPrincipal({ userId: "user-b", keyId: "akey_b" }),
      () => getCurrentSession(),
    );

    expect(first?.userId).toBe("user-a");
    expect(second?.userId).toBe("user-b");
  });

  test("falls back to the cookie session when no principal is in scope", async () => {
    const session = await getCurrentSession();

    expect(session?.userId).toBe("user-cookie");
    expect(headersMock).toHaveBeenCalled();
  });

  // `lastActiveAt` is a record of people using the app, so machine traffic must not schedule a D1
  // write on every authenticated API/MCP call just for asking who it is.
  test("stamps user activity for cookie callers and never for bearer credentials", async () => {
    await runWithPrincipal(buildPrincipal(), () => getCurrentSession());
    expect(touchUserLastActiveAtMock).not.toHaveBeenCalled();

    await getCurrentSession();
    expect(touchUserLastActiveAtMock).toHaveBeenCalledExactlyOnceWith("user-cookie");
  });

  test("keeps the cookie path memoized within a request", async () => {
    await runWithRequestReadScope({ method: "GET", run: async () => {
      await getCurrentSession();
      await getCurrentSession();
    } });

    expect(getSessionMock).toHaveBeenCalledTimes(1);
  });

  test("does not leak a cookie session into a bearer request", async () => {
    await getCurrentSession();

    const session = await runWithPrincipal(buildPrincipal(), () => getCurrentSession());

    expect(session?.userId).toBe("user-key");
    expect(headersMock).toHaveBeenCalledTimes(1);
    expect(getSessionMock).toHaveBeenCalledTimes(1);
  });
});

const { runWithFrameworkRequest } = await import("./request-transport.ts");
function getCurrentSession() {
  return runWithFrameworkRequest({ method: "GET", run: readCurrentSession });
}
