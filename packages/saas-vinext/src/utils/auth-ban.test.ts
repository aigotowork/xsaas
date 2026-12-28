/** @aiPurpose Pin authoritative native browser identity, refusal and application user projection. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { APIError } from "better-auth/api";

import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { createCurrentSessionReader, type CurrentSessionDependencies } from "@xsaas/saas-server/modules/identity/auth/index.ts";

const { getSessionMock, createLifecycleMock, resolveSelectedWorkspaceMock, touchUserLastActiveAtMock, cookieHeaderMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  createLifecycleMock: vi.fn(),
  resolveSelectedWorkspaceMock: vi.fn(),
  touchUserLastActiveAtMock: vi.fn(),
  cookieHeaderMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: cookieHeaderMock }),
  headers: async () => new Headers({ cookie: `${SESSION_COOKIE_NAME}=signed-native-token` }),
}));
vi.mock("react", () => ({ cache: (fn: unknown) => fn }));
vi.mock("@xsaas/saas-server/composition/identity/auth.ts", () => ({ createApplicationAuth: () => ({ api: { getSession: getSessionMock } }) }));
vi.mock("@xsaas/saas-server/composition/identity/session.ts", () => ({
  createApplicationSessionWorkspaceSelection: createLifecycleMock,
  createApplicationCurrentSessionReader: ({ readCookieSession }: Pick<CurrentSessionDependencies, "readCookieSession">) => createCurrentSessionReader({ readCookieSession, touchUserLastActiveAt: touchUserLastActiveAtMock }),
}));

const { getCurrentSession: readCurrentSession, getSessionFromRequestCookies } = await import("./auth");
const { runWithRequestReadScope } = await import("@xsaas/saas-cloudflare/runtime/request-read-scope.ts");

function nativeIdentity(bannedAt: Date | null = null) {
  const createdAt = new Date("2026-01-01T00:00:00Z");
  return {
    session: {
      id: "native-session", userId: "user-1", createdAt, updatedAt: createdAt,
      expiresAt: new Date(Date.now() + 60_000), ipAddress: "203.0.113.2", userAgent: "fixture-agent", selectedTeam: "team-current",
    },
    user: {
      id: "user-1", email: "user@example.com", firstName: "Ada", lastName: "Lovelace",
      image: "avatar.png", role: ROLES_ENUM.ADMIN, emailVerified: true, emailVerifiedAt: createdAt,
      preferredLocale: ENABLED_LOCALES[0], createdAt, updatedAt: createdAt, bannedAt,
    },
  };
}

describe("authoritative browser sessions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cookieHeaderMock.mockReturnValue(`${SESSION_COOKIE_NAME}=signed-native-token`);
    getSessionMock.mockResolvedValue(nativeIdentity());
    createLifecycleMock.mockReturnValue({ resolveSelectedWorkspace: resolveSelectedWorkspaceMock });
    resolveSelectedWorkspaceMock.mockResolvedValue({ teams: [], selectedTeam: "team-current" });
  });

  test("maps native dates, identity and live workspace state without refreshing a session", async () => {
    const native = nativeIdentity();
    getSessionMock.mockResolvedValue(native);

    const session = await getCurrentSession();

    expect(session).toMatchObject({
      kind: "cookie", id: native.session.id, userId: native.user.id,
      createdAt: native.session.createdAt.getTime(), expiresAt: native.session.expiresAt.getTime(),
      ip: native.session.ipAddress, userAgent: native.session.userAgent, selectedTeam: "team-current",
      user: { avatar: native.user.image, role: ROLES_ENUM.ADMIN, emailVerified: true,
        emailVerifiedAt: native.user.emailVerifiedAt, preferredLocale: native.user.preferredLocale, initials: "AL" },
    });
    expect(getSessionMock).toHaveBeenCalledWith({ headers: expect.any(Headers), query: { disableRefresh: true } });
    expect(resolveSelectedWorkspaceMock).toHaveBeenCalledExactlyOnceWith({ userId: native.user.id, selectedTeam: "team-current" });
    expect(createLifecycleMock).toHaveBeenCalledExactlyOnceWith({ owner: {
      id: native.user.id, email: native.user.email, firstName: native.user.firstName, lastName: native.user.lastName,
      emailVerified: true, bannedAt: null,
    } });
    expect(touchUserLastActiveAtMock).toHaveBeenCalledExactlyOnceWith(native.user.id);
  });

  test("refuses the live native user's ban before workspace hydration or activity", async () => {
    const native = nativeIdentity(new Date());
    getSessionMock.mockResolvedValue(native);

    await expect(getCurrentSession()).resolves.toBeNull();

    expect(resolveSelectedWorkspaceMock).not.toHaveBeenCalled();
    expect(touchUserLastActiveAtMock).not.toHaveBeenCalled();
  });

  test("normalizes the native account-ban error to refused browser identity", async () => {
    getSessionMock.mockRejectedValue(new APIError("FORBIDDEN", { code: "ACCOUNT_BANNED", message: "Account suspended" }));

    await expect(getCurrentSession()).resolves.toBeNull();

    expect(resolveSelectedWorkspaceMock).not.toHaveBeenCalled();
    expect(touchUserLastActiveAtMock).not.toHaveBeenCalled();
  });

  test("preserves native errors unrelated to an account ban", async () => {
    const error = new APIError("FORBIDDEN", { code: "OTHER_POLICY", message: "Other policy" });
    getSessionMock.mockRejectedValue(error);

    await expect(getCurrentSession()).rejects.toBe(error);
  });

  test("honors native session refusal before hydrating identity", async () => {
    getSessionMock.mockResolvedValue(null);

    await expect(getCurrentSession()).resolves.toBeNull();

    expect(resolveSelectedWorkspaceMock).not.toHaveBeenCalled();
    expect(touchUserLastActiveAtMock).not.toHaveBeenCalled();
  });

  test("rechecks native authority for each raw Worker request", async () => {
    const request = new Request("https://example.com", { headers: { cookie: `${SESSION_COOKIE_NAME}=signed-native-token` } });
    await expect(getSessionFromRequestCookies(request)).resolves.toMatchObject({ userId: "user-1" });
    getSessionMock.mockResolvedValue(null);

    await expect(getSessionFromRequestCookies(request)).resolves.toBeNull();

    expect(getSessionMock).toHaveBeenCalledTimes(2);
  });

  test("propagates an unavailable native backend instead of returning anonymous identity", async () => {
    getSessionMock.mockRejectedValue(new Error("D1 unavailable"));

    await expect(getCurrentSession()).rejects.toThrow("D1 unavailable");

    expect(resolveSelectedWorkspaceMock).not.toHaveBeenCalled();
  });

  test("native cookie writes replace anonymous or signed-in identity within one invocation", async () => {
    await runWithRequestReadScope({ method: "GET", run: async () => {
      cookieHeaderMock.mockReturnValue("");
      await expect(getCurrentSession()).resolves.toBeNull();
      expect(getSessionMock).not.toHaveBeenCalled();

      cookieHeaderMock.mockReturnValue(`${SESSION_COOKIE_NAME}=new-native-token`);
      getSessionMock.mockImplementationOnce(async ({ headers }: { headers: Headers }) => {
        expect(headers.get("cookie")).toBe(`${SESSION_COOKIE_NAME}=new-native-token`);
        return nativeIdentity();
      });
      await expect(getCurrentSession()).resolves.toMatchObject({ userId: "user-1" });

      cookieHeaderMock.mockReturnValue("");
      await expect(getCurrentSession()).resolves.toBeNull();
    } });
    expect(getSessionMock).toHaveBeenCalledTimes(1);
  });
});

const { runWithFrameworkRequest } = await import("./request-transport.ts");
function getCurrentSession() {
  return runWithFrameworkRequest({ method: "GET", run: readCurrentSession });
}
