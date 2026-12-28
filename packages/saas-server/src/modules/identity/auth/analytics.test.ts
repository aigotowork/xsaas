import { beforeEach, describe, expect, test, vi } from "vitest";

const runtime = vi.hoisted(() => ({
  rows: vi.fn(), select: vi.fn(), attribution: vi.fn(), bind: vi.fn(), record: vi.fn(), validatedAction: false,
}));
vi.mock("server-only", () => ({}));
vi.mock("./action-context", () => ({ isValidatedAuthAction: () => runtime.validatedAction }));

import { createAuthAnalytics } from "./analytics";
const { recordAuthUserCreated, recordAuthUserVerified, recordNativeAuthLogin } = createAuthAnalytics({
  facts: {
    findRegistration: async () => { runtime.select(); return (await runtime.rows())[0]; },
    findVerification: async () => { runtime.select(); return (await runtime.rows())[0]; },
  },
  accountWorkspace: { recordFact: runtime.record, bindAuthentication: runtime.bind, recordLogin: vi.fn() },
  readAttribution: runtime.attribution, now: () => new Date(0),
});

type NativeContext = NonNullable<Parameters<typeof recordNativeAuthLogin>[0]["context"]>;

const REGISTERED_AT = 1_790_000_000_000;
const VERIFIED_AT = REGISTERED_AT + 1_000;
const SESSION_AT = VERIFIED_AT + 1_000;
const ANALYTICS = { sourceSurface: "web", contextId: "consented-context" };

beforeEach(() => {
  vi.clearAllMocks();
  runtime.rows.mockReset().mockResolvedValue([{ method: "google", occurredAt: REGISTERED_AT }]);
  runtime.select.mockReset();
  runtime.attribution.mockReset().mockResolvedValue(ANALYTICS);
  runtime.bind.mockReset().mockResolvedValue(ANALYTICS);
  runtime.record.mockReset().mockResolvedValue(undefined);
  runtime.validatedAction = false;
});

function nativeContext({ path = "/callback/:id", provider = "google", authenticated = false, newSession = true }: {
  path?: string; provider?: string; authenticated?: boolean; newSession?: boolean;
} = {}): NativeContext {
  return {
    path, headers: new Headers({ cookie: "analytics_context=consented-token; session=private-session" }),
    params: { id: provider }, body: { provider },
    context: {
      session: authenticated ? { user: { id: "existing-user" } } : null,
      newSession: newSession ? { session: { id: "native-session", createdAt: new Date(SESSION_AT) }, user: { id: "resolved-user" } } : null,
    },
  };
}

describe("committed native account creation", () => {
  test.each(["password", "google", "github", "oidc"])("reads original %s registration time and method from the durable fact", async (method) => {
    runtime.rows.mockResolvedValue([{ method, occurredAt: REGISTERED_AT }]);
    const context = nativeContext({ path: method === "password" ? "/sign-up/email" : "/callback/:id", provider: "private-tenant-provider" });
    await recordAuthUserCreated({ userId: "resolved-user", context });
    expect(runtime.attribution).toHaveBeenCalledWith({ headers: context.headers, userId: null });
    expect(runtime.record).toHaveBeenCalledWith({ analytics: ANALYTICS, fact: { kind: "account_created", userId: "resolved-user", method, occurredAt: REGISTERED_AT } });
    expect(JSON.stringify(runtime.record.mock.calls)).not.toContain("private-tenant-provider");
  });

  test("signup reprojection retains the account source and original occurrence time", async () => {
    const input = { userId: "resolved-user", context: nativeContext() };
    await recordAuthUserCreated(input);
    await recordAuthUserCreated(input);
    expect(runtime.record.mock.calls[0]?.[0]).toEqual(runtime.record.mock.calls[1]?.[0]);
  });

  test.each([{ rows: [] }, { rows: [{ method: "private@example.test", occurredAt: REGISTERED_AT }] }])("absent or unapproved registration method emits nothing: $rows", async ({ rows }) => {
    runtime.rows.mockResolvedValue(rows);
    await recordAuthUserCreated({ userId: "resolved-user", context: nativeContext() });
    expect(runtime.record).not.toHaveBeenCalled();
  });

  test.each(["/link-social", "/passkey/verify-registration", "/get-session", "/update-user"])("%s is not a new-account analytics entrance", async (path) => {
    await recordAuthUserCreated({ userId: "resolved-user", context: nativeContext({ path }) });
    expect(runtime.select).not.toHaveBeenCalled();
    expect(runtime.record).not.toHaveBeenCalled();
  });

  test("a callback that just created this user binds its attribution without also counting login", async () => {
    const context = nativeContext();
    await recordAuthUserCreated({ userId: "resolved-user", context });
    await recordNativeAuthLogin({ context });
    expect(runtime.bind).toHaveBeenCalledWith({ analytics: ANALYTICS, userId: "resolved-user" });
    expect(runtime.record).toHaveBeenCalledTimes(1);
    expect(runtime.record.mock.calls[0]?.[0].fact.kind).toBe("account_created");
  });

  test("signup projection failure still suppresses login for that committed create", async () => {
    const context = nativeContext();
    runtime.rows.mockRejectedValue(new Error("private-D1-detail"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(recordAuthUserCreated({ userId: "resolved-user", context })).resolves.toBeUndefined();
      await expect(recordNativeAuthLogin({ context })).resolves.toBeUndefined();
      expect(runtime.record).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledWith("Native auth analytics recording failed");
    } finally {
      log.mockRestore();
    }
  });
});

describe("first native verification fact", () => {
  test("projects first verified time with the same account identity on duplicate verification observations", async () => {
    runtime.rows.mockResolvedValue([{ emailVerified: true, emailVerifiedAt: new Date(VERIFIED_AT) }]);
    const context = nativeContext({ path: "/verify-email" });
    await recordAuthUserVerified({ userId: "resolved-user", context });
    await recordAuthUserVerified({ userId: "resolved-user", context });
    expect(runtime.record).toHaveBeenCalledWith({ analytics: ANALYTICS, fact: {
      kind: "email_verification", userId: "resolved-user", previouslyVerified: false, nowVerified: true, occurredAt: VERIFIED_AT,
    } });
    expect(runtime.record.mock.calls[0]?.[0]).toEqual(runtime.record.mock.calls[1]?.[0]);
  });

  test.each([
    { rows: [] }, { rows: [{ emailVerified: false, emailVerifiedAt: new Date(VERIFIED_AT) }] }, { rows: [{ emailVerified: true, emailVerifiedAt: null }] },
  ])("missing first verification facts emit nothing: $rows", async ({ rows }) => {
    runtime.rows.mockResolvedValue(rows);
    await recordAuthUserVerified({ userId: "resolved-user", context: nativeContext({ path: "/verify-email" }) });
    expect(runtime.record).not.toHaveBeenCalled();
  });

  test("profile updates on an already verified user never manufacture verification events", async () => {
    await recordAuthUserVerified({ userId: "resolved-user", context: nativeContext({ path: "/update-user" }) });
    expect(runtime.select).not.toHaveBeenCalled();
    expect(runtime.record).not.toHaveBeenCalled();
  });
});

describe("native explicit login", () => {
  test.each([
    { path: "/sign-in/email", provider: "unused", method: "password" },
    { path: "/passkey/verify-authentication", provider: "unused", method: "passkey" },
    { path: "/callback/:id", provider: "google", method: "google" },
    { path: "/callback/:id", provider: "github", method: "github" },
    { path: "/callback/:id", provider: "private-tenant-provider", method: "oidc" },
  ])("records $method once per native session with only an allowlisted method", async ({ path, provider, method }) => {
    const context = nativeContext({ path, provider });
    await recordNativeAuthLogin({ context });
    expect(runtime.record).toHaveBeenCalledWith({ analytics: ANALYTICS, fact: {
      kind: "authenticated", attemptId: "native-session", method, intent: "explicit_login", occurredAt: SESSION_AT,
    } });
    expect(JSON.stringify(runtime.record.mock.calls)).not.toContain("private-tenant-provider");
  });

  test("existing account login is independent of another request's new registration marker", async () => {
    await recordAuthUserCreated({ userId: "resolved-user", context: nativeContext() });
    runtime.record.mockClear();
    await recordNativeAuthLogin({ context: nativeContext() });
    expect(runtime.record.mock.calls[0]?.[0].fact.kind).toBe("authenticated");
  });

  test("repeated after hooks keep the native session's stable deduplication identity", async () => {
    const context = nativeContext();
    await recordNativeAuthLogin({ context });
    await recordNativeAuthLogin({ context });
    expect(runtime.record.mock.calls[0]?.[0]).toEqual(runtime.record.mock.calls[1]?.[0]);
  });

  test("password Action login is already recorded by the existing Action service", async () => {
    runtime.validatedAction = true;
    await recordNativeAuthLogin({ context: nativeContext({ path: "/sign-in/email" }) });
    expect(runtime.attribution).not.toHaveBeenCalled();
    expect(runtime.record).not.toHaveBeenCalled();
  });

  test.each(["/get-session", "/link-social", "/passkey/verify-registration", "/update-session"])("%s is not explicit login", async (path) => {
    await recordNativeAuthLogin({ context: nativeContext({ path }) });
    expect(runtime.attribution).not.toHaveBeenCalled();
    expect(runtime.record).not.toHaveBeenCalled();
  });

  test("verification session binds the proven account but is not a login", async () => {
    runtime.validatedAction = true;
    await recordNativeAuthLogin({ context: nativeContext({ path: "/verify-email" }) });
    expect(runtime.bind).toHaveBeenCalledWith({ analytics: ANALYTICS, userId: "resolved-user" });
    expect(runtime.record).not.toHaveBeenCalled();
  });

  test.each([
    nativeContext({ authenticated: true }), nativeContext({ newSession: false }), null,
  ])("authenticated linking or unsuccessful authentication emits nothing: %o", async (context) => {
    await recordNativeAuthLogin({ context });
    expect(runtime.attribution).not.toHaveBeenCalled();
    expect(runtime.record).not.toHaveBeenCalled();
  });

  test("absence of consent or failed account binding never fabricates attribution", async () => {
    runtime.attribution.mockResolvedValue({ sourceSurface: "web", contextId: null });
    runtime.bind.mockResolvedValue(undefined);
    await recordNativeAuthLogin({ context: nativeContext() });
    expect(runtime.record).not.toHaveBeenCalled();
  });

  test("analytics failure cannot reject a successful native login or leak exception details", async () => {
    runtime.attribution.mockRejectedValue(new Error("private-cookie-and-backend-detail"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(recordNativeAuthLogin({ context: nativeContext() })).resolves.toBeUndefined();
      expect(log).toHaveBeenCalledWith("Native auth analytics recording failed");
    } finally {
      log.mockRestore();
    }
  });
});
