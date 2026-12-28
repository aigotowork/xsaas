/** @aiPurpose Pin native cookie forwarding and browser identity cookie cleanup. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { AUTH_SESSION_PRESENT_COOKIE_NAME, SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { createCurrentSessionReader, type CurrentSessionDependencies } from "@xsaas/saas-server/modules/identity/auth/index.ts";

const { cookieStore, getSessionMock } = vi.hoisted(() => ({
  cookieStore: { delete: vi.fn() }, getSessionMock: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => cookieStore, headers: async () => new Headers() }));
vi.mock("react", () => ({ cache: (fn: unknown) => fn }));
vi.mock("@xsaas/saas-server/composition/identity/auth.ts", () => ({ createApplicationAuth: () => ({ api: { getSession: getSessionMock } }) }));
vi.mock("@xsaas/saas-server/composition/identity/session.ts", () => ({
  createApplicationSessionWorkspaceSelection: () => ({ resolveSelectedWorkspace: vi.fn() }),
  createApplicationCurrentSessionReader: ({ readCookieSession }: Pick<CurrentSessionDependencies, "readCookieSession">) => createCurrentSessionReader({ readCookieSession, touchUserLastActiveAt: vi.fn() }),
}));

const { deleteSessionTokenCookie, getSessionFromRequestCookies } = await import("./auth");

describe("native browser session cookies", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSessionMock.mockResolvedValue(null);
  });

  test.each([SESSION_COOKIE_NAME, `__Secure-${SESSION_COOKIE_NAME}`])("forwards %s unchanged to native signature validation", async (name) => {
    const cookie = `${name}=token.signature%2B%2F%3D`;
    const request = new Request("https://example.com", { headers: { cookie, "x-request-id": "request-1" } });

    await expect(getSessionFromRequestCookies(request)).resolves.toBeNull();

    const input = getSessionMock.mock.calls[0][0] as { headers: Headers; query: { disableRefresh: boolean } };
    expect(input.headers.get("cookie")).toBe(cookie);
    expect(input.headers.get("x-request-id")).toBe("request-1");
    expect(input.query).toEqual({ disableRefresh: true });
  });

  test.each(["", "unrelated=1", `${AUTH_SESSION_PRESENT_COOKIE_NAME}=1`])("skips native lookup without an identity cookie: %s", async (cookie) => {
    await expect(getSessionFromRequestCookies(new Request("https://example.com", { headers: { cookie } }))).resolves.toBeNull();

    expect(getSessionMock).not.toHaveBeenCalled();
  });

  test("deletes both native cookie names and the readable session hint", async () => {
    await deleteSessionTokenCookie();

    expect(cookieStore.delete.mock.calls).toEqual([
      [SESSION_COOKIE_NAME], [`__Secure-${SESSION_COOKIE_NAME}`], [AUTH_SESSION_PRESENT_COOKIE_NAME],
    ]);
  });
});
