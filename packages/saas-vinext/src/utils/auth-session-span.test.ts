/** @aiPurpose Verify native session validation emits bounded outcomes without identity attributes. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { createCurrentSessionReader, type CurrentSessionDependencies } from "@xsaas/saas-server/modules/identity/auth/index.ts";

const SESSION_VALIDATE_SPAN_NAME = "app.auth.session.validate";
const SESSION_OUTCOME_ATTRIBUTE = "app.auth.session.outcome";

const { requestHeaders, enteredSpans, getSessionMock, spanAttributes } = vi.hoisted(() => ({
  requestHeaders: new Headers(),
  enteredSpans: [] as string[],
  getSessionMock: vi.fn(),
  spanAttributes: new Map<string, unknown>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => requestHeaders,
  cookies: async () => ({ toString: () => requestHeaders.get("cookie") ?? "" }),
}));
vi.mock("react", () => ({ cache: (fn: unknown) => fn }));
vi.mock("@xsaas/saas-server/composition/identity/auth.ts", () => ({ createApplicationAuth: () => ({ api: { getSession: getSessionMock } }) }));
vi.mock("@xsaas/saas-server/composition/identity/session.ts", () => ({
  createApplicationSessionWorkspaceSelection: () => ({ resolveSelectedWorkspace: async () => ({ teams: [], selectedTeam: undefined }) }),
  createApplicationCurrentSessionReader: ({ readCookieSession }: Pick<CurrentSessionDependencies, "readCookieSession">) => createCurrentSessionReader({ readCookieSession, touchUserLastActiveAt: vi.fn() }),
}));
vi.mock("@xsaas/saas-cloudflare/runtime/trace.ts", () => ({
  withSpan: ({ name, run }: { name: string; run: (span: unknown) => Promise<unknown> }) => {
    enteredSpans.push(name);
    return run({ setAttribute: (key: string, value: unknown) => { spanAttributes.set(key, value); } });
  },
}));

const { getCurrentSession: readCurrentSession } = await import("./auth");

function nativeIdentity(bannedAt: Date | null = null) {
  return {
    session: { id: "native-session", userId: "user-1", createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) },
    user: { id: "user-1", email: "user@example.com", bannedAt },
  };
}

describe("native session validate span", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    enteredSpans.length = 0;
    spanAttributes.clear();
    requestHeaders.set("cookie", `${SESSION_COOKIE_NAME}=signed-native-token`);
  });

  test("tags a native session as valid", async () => {
    getSessionMock.mockResolvedValue(nativeIdentity());

    await expect(getCurrentSession()).resolves.toMatchObject({ userId: "user-1" });

    expectOutcome("valid");
  });

  test("tags a session refused by native authority as missing", async () => {
    getSessionMock.mockResolvedValue(null);

    await expect(getCurrentSession()).resolves.toBeNull();

    expectOutcome("missing");
  });

  test("tags a live user's ban as banned", async () => {
    getSessionMock.mockResolvedValue(nativeIdentity(new Date()));

    await expect(getCurrentSession()).resolves.toBeNull();

    expectOutcome("banned");
  });

  test("opens no span when no native session cookie is supplied", async () => {
    requestHeaders.delete("cookie");

    await expect(getCurrentSession()).resolves.toBeNull();

    expect(enteredSpans).toEqual([]);
    expect(getSessionMock).not.toHaveBeenCalled();
  });

  test("puts no user or session identifier on the span", async () => {
    getSessionMock.mockResolvedValue(nativeIdentity());

    await getCurrentSession();

    expect([...spanAttributes.keys()]).toEqual([SESSION_OUTCOME_ATTRIBUTE]);
  });
});

function expectOutcome(outcome: string): void {
  expect(enteredSpans).toEqual([SESSION_VALIDATE_SPAN_NAME]);
  expect(spanAttributes.get(SESSION_OUTCOME_ATTRIBUTE)).toBe(outcome);
}

const { runWithFrameworkRequest } = await import("./request-transport.ts");
function getCurrentSession() {
  return runWithFrameworkRequest({ method: "GET", run: readCurrentSession });
}
