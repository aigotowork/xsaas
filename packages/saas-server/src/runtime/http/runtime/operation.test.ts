import { validator } from "hono/validator";
import { Hono } from "hono";
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { minString, z } from "@xsaas/saas-server/contracts/validation.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { API_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { assertOperationAudience } from "@xsaas/saas-server/runtime/operation/audience-guards.ts";

const { fakeSpan, spanAttributes } = vi.hoisted(() => {
  const attributes = new Map<string, unknown>();
  const span = {
    isTraced: true,
    recordException: vi.fn(),
    setAttribute: vi.fn((key: string, value: unknown) => {
      attributes.set(key, value);

      return span;
    }),
    setAttributes: vi.fn((values: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(values)) {
        attributes.set(key, value);
      }

      return span;
    }),
  };

  return { fakeSpan: span, spanAttributes: attributes };
});

vi.mock("server-only", () => ({}));

// Pass-through, like the runtime: the real `withSpan` runs, so its exception policy is under test.
vi.mock("cloudflare:workers", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  tracing: {
    enterSpan: (_name: string, callback: (span: typeof fakeSpan) => unknown) => callback(fakeSpan),
  },
}));

// The problem mapper reaches the KV limiter through `with-rate-limit`; stubbing it keeps the
// Worker-only `cloudflare:workers` import out of a plain unit run.
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: vi.fn() }));
vi.mock("@xsaas/saas-server/runtime/http/middleware/rate-limit.ts", () => ({ authedRateLimit: (_c: unknown, next: () => Promise<void>) => next() }));

vi.mock("@xsaas/saas-server/runtime/utils/is-test-mode.ts", () => ({ isTestMode: () => false }));

vi.mock("@xsaas/saas-cloudflare/runtime/rate-limit.ts", () => ({
  checkRateLimit: vi.fn(),
  resetRateLimit: vi.fn(),
}));

const { ActionError } = await import("@xsaas/saas-server/contracts/action-error.ts");
const { problemJsonErrorHandler } = await import("@xsaas/saas-server/runtime/http/middleware/problem-json.ts");
const { createApiOperation, readOperationPolicy } = await import("@xsaas/saas-server/runtime/http/runtime/operation.ts");
const apiOperation = createApiOperation({
  assertAudience: assertOperationAudience,
  authenticate: (_c, next) => next(),
  readCookieSession: async () => null,
  isLiveAdmin: async () => false,
  createAnalyticsAttribution: () => async () => ({ sourceSurface: "web", contextId: null }),
});
const { runWithPrincipal, toApiAudience } = await import("@xsaas/saas-server/runtime/operation/principal.ts");

const ACCOUNT_SCOPE = "profile:write";
const TEAM_SCOPE = "teams:write";
const OWN_TEAM_ID = "team_own";
const OTHER_TEAM_ID = "team_other";
const bodySchema = z.object({ name: minString(1) });

function apiValidator() {
  return validator("json", (value, c) => {
    const parsed = bodySchema.safeParse(value, { reportInput: true });
    if (!parsed.success) {
      return c.json({ code: "INPUT_PARSE_ERROR" }, 400);
    }
    return parsed.data;
  });
}

const HANDLER_ERROR_CODE = "NOT_FOUND";
const OUTCOME_ATTRIBUTE = "app.operation.outcome";

// Holds the whole catalog unless a test narrows it, so an audience test can only ever fail on the
// audience. There is no "unrestricted" principal: a cookie caller never enters the ALS at all.
function principal({
  scopes = [...API_SCOPE_NAMES],
  teamId = null,
}: { scopes?: string[]; teamId?: string | null } = {}): ApiPrincipal {
  return {
    kind: "api-key",
    keyId: "akey_1",
    userId: "user_1",
    scopes,
    audience: toApiAudience(teamId),
  } as ApiPrincipal;
}

// Mirrors real routes: the guard is spread ahead of the validator, which is the whole point.
function createApp() {
  const app = new Hono<ApiEnv>();
  app.onError(problemJsonErrorHandler);

  app.patch(
    "/me",
    ...apiOperation({
      serverAction: false,
      auth: "bearer",
      operationId: "updateMe",
      scope: ACCOUNT_SCOPE,
      audience: "account",
    }),
    apiValidator(),
    (c) => c.json(c.req.valid("json")),
  );

  app.patch(
    "/teams/:teamId",
    ...apiOperation({
      serverAction: false,
      auth: "bearer",
      operationId: "updateTeam",
      scope: TEAM_SCOPE,
      audience: "team",
    }),
    apiValidator(),
    (c) => c.json(c.req.valid("json")),
  );

  app.get(
    "/teams",
    ...apiOperation({
      serverAction: false,
      auth: "bearer",
      operationId: "listTeams",
      scope: "teams:read",
      audience: "any",
    }),
    (c) => c.json({ ok: true }),
  );

  app.get(
    "/boom",
    ...apiOperation({
      serverAction: false,
      auth: "bearer",
      operationId: "boom",
      scope: "teams:read",
      audience: "any",
    }),
    () => {
      throw new ActionError(HANDLER_ERROR_CODE, "The handler failed.");
    },
  );

  app.get(
    "/crash",
    ...apiOperation({
      serverAction: false,
      auth: "bearer",
      operationId: "crash",
      scope: "teams:read",
      audience: "any",
    }),
    () => {
      throw new Error("unexpected");
    },
  );

  return app;
}

async function call({
  path,
  method = "PATCH",
  scopes,
  teamId = null,
  body,
  withoutCredential = false,
}: {
  path: string;
  method?: string;
  scopes?: string[];
  teamId?: string | null;
  body?: unknown;
  withoutCredential?: boolean;
}) {
  const request = new Request(`http://localhost${path}`, {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const fetchApp = () => createApp().fetch(request);
  const response = withoutCredential
    ? await fetchApp()
    : await runWithPrincipal(principal({ scopes, teamId }), fetchApp);

  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

describe("scope enforcement", () => {
  test.each([
    { label: "neither action", scopes: [], readStatus: 403, writeStatus: 403 },
    { label: "read only", scopes: ["teams:read"], readStatus: 200, writeStatus: 403 },
    { label: "write only", scopes: ["teams:write"], readStatus: 403, writeStatus: 200 },
    { label: "both actions", scopes: ["teams:read", "teams:write"], readStatus: 200, writeStatus: 200 },
  ])("AK-A01 treats read and write independently: $label", async ({ scopes, readStatus, writeStatus }) => {
    const read = await call({ path: "/teams", method: "GET", scopes });
    const write = await call({ path: `/teams/${OWN_TEAM_ID}`, scopes, body: { name: "updated" } });

    expect(read.status).toBe(readStatus);
    expect(write.status).toBe(writeStatus);
    if (readStatus === 403) {
      expect(read.body).toMatchObject({ code: "FORBIDDEN" });
      expect(read.body).not.toHaveProperty("ok");
    }
    if (writeStatus === 403) {
      expect(write.body).toMatchObject({ code: "FORBIDDEN" });
      expect(write.body).not.toHaveProperty("name");
    }
  });

  test("refuses an out-of-scope credential before the body is validated", async () => {
    const { status, body } = await call({
      path: "/me",
      scopes: ["profile:read"],
      body: { wrong: "shape" },
    });

    expect(status).toBe(403);
    expect(body.code).toBe("FORBIDDEN");
    // The regression: validating first answered 400 and disclosed the schema to a caller that is
    // not allowed to call the operation at all.
    expect(body.errors).toBeUndefined();
  });

  test("names the missing scope in the detail so an agent can request it", async () => {
    const { body } = await call({ path: "/me", scopes: [], body: {} });

    expect(body.detail).toContain(ACCOUNT_SCOPE);
  });

  test("still validates the body once the scope is held", async () => {
    const { status, body } = await call({
      path: "/me",
      scopes: [ACCOUNT_SCOPE],
      body: { wrong: "shape" },
    });

    expect(status).toBe(400);
    expect(body.code).toBe("INPUT_PARSE_ERROR");
  });

  test("passes a request that holds the scope and a valid body", async () => {
    const { status, body } = await call({
      path: "/me",
      scopes: [ACCOUNT_SCOPE],
      body: { name: "ok" },
    });

    expect(status).toBe(200);
    expect(body.name).toBe("ok");
  });

  test("lets a credential holding the whole catalog through to the handler", async () => {
    const { status } = await call({ path: "/me", body: { name: "ok" } });

    expect(status).toBe(200);
  });

  // Fails closed: the guard runs inside the API layer, which always establishes a principal, so
  // reaching it without one means the request was never authenticated.
  test("refuses a request that carries no credential at all", async () => {
    const { status } = await call({ path: "/me", body: { name: "ok" }, withoutCredential: true });

    expect(status).toBe(401);
  });
});

describe("account audience", () => {
  test("refuses a team credential before the body is validated", async () => {
    const { status, body } = await call({ path: "/me", teamId: OWN_TEAM_ID, body: { wrong: 1 } });

    expect(status).toBe(403);
    expect(body.code).toBe("FORBIDDEN");
    // Same reason the scope guard runs first: a caller that may not call the operation at all
    // must not learn its request schema from a 400.
    expect(body.errors).toBeUndefined();
  });

  test("names the audience team so an agent knows which credential to swap", async () => {
    const { body } = await call({ path: "/me", teamId: OWN_TEAM_ID, body: {} });

    expect(body.detail).toContain(OWN_TEAM_ID);
  });

  test("lets a personal credential through to validation", async () => {
    const { status, body } = await call({ path: "/me", body: { name: "ok" } });

    expect(status).toBe(200);
    expect(body.name).toBe("ok");
  });
});

describe("team audience", () => {
  test("passes a team credential addressing its own team", async () => {
    const { status } = await call({
      path: `/teams/${OWN_TEAM_ID}`,
      teamId: OWN_TEAM_ID,
      body: { name: "ok" },
    });

    expect(status).toBe(200);
  });

  test("refuses a team credential addressing another team", async () => {
    const { status, body } = await call({
      path: `/teams/${OTHER_TEAM_ID}`,
      teamId: OWN_TEAM_ID,
      body: { name: "ok" },
    });

    expect(status).toBe(403);
    expect(body.code).toBe("FORBIDDEN");
    expect(body.detail).toContain(OWN_TEAM_ID);
  });

  test("leaves a personal credential unrestricted", async () => {
    const { status } = await call({ path: `/teams/${OTHER_TEAM_ID}`, body: { name: "ok" } });

    expect(status).toBe(200);
  });
});

describe("any audience", () => {
  test("admits both credential kinds, leaving the narrowing to the service layer", async () => {
    for (const teamId of [null, OWN_TEAM_ID]) {
      const { status } = await call({ path: "/teams", method: "GET", teamId });

      expect(status).toBe(200);
    }
  });
});

describe("apiOperation", () => {
  test("keeps native session and attribution readers lazy and isolated per invocation", async () => {
    const readCookieSession = vi.fn(async () => null);
    const isLiveAdmin = vi.fn(async () => false);
    const readAttribution = vi.fn(async ({ userId }: { userId: string; headers: Headers }) => ({ sourceSurface: "web" as const, contextId: userId }));
    const createAnalyticsAttribution = vi.fn(() => readAttribution);
    const authenticate = vi.fn((_c: unknown, next: () => Promise<void>) => next());
    const guard = createApiOperation({ authenticate, readCookieSession, isLiveAdmin, createAnalyticsAttribution });
    const app = new Hono<ApiEnv>();
    app.get("/native-facts", ...guard({ auth: "none", serverAction: false, operationId: "readNativeFacts", scope: null, audience: "any" }), async (c) => {
      const operation = c.get("operationContext");
      if (!operation.getCookieSession || !operation.getRequestHeaders) {
        throw new Error("Native HTTP facts are required.");
      }
      await Promise.all([operation.getCookieSession(), operation.getCookieSession()]);
      const headers = await operation.getRequestHeaders();
      headers.set("cookie", "changed-copy");
      const first = await operation.getAnalyticsAttribution({ userId: "trusted-user" });
      const second = await operation.getAnalyticsAttribution({ userId: "trusted-user" });
      return c.json({ first, second });
    });
    expect(readCookieSession).not.toHaveBeenCalled();
    expect(createAnalyticsAttribution).not.toHaveBeenCalled();
    for (const cookie of ["first=opaque", "second=opaque"]) {
      const request = new Request("https://example.test/native-facts", { headers: { cookie } });
      const response = await app.fetch(request);
      expect(await response.json()).toEqual({
        first: { sourceSurface: "rest", contextId: "trusted-user" },
        second: { sourceSurface: "rest", contextId: "trusted-user" },
      });
      expect(readCookieSession).toHaveBeenLastCalledWith({ headers: request.headers });
      expect(readAttribution).toHaveBeenLastCalledWith({ userId: "trusted-user", headers: expect.any(Headers) });
      expect(readAttribution.mock.calls.at(-1)?.[0].headers.get("cookie")).toBe(cookie);
      expect(request.headers.get("cookie")).toBe(cookie);
    }
    expect(readCookieSession).toHaveBeenCalledTimes(4);
    expect(createAnalyticsAttribution).toHaveBeenCalledTimes(2);
    expect(readAttribution).toHaveBeenCalledTimes(4);
    expect(authenticate).not.toHaveBeenCalled();
    expect(isLiveAdmin).not.toHaveBeenCalled();
  });

  test("carries the contract policy on the guard", () => {
    const [guard] = apiOperation({
      serverAction: false,
      auth: "bearer",
      operationId: "updateTeam",
      scope: TEAM_SCOPE,
      audience: "team",
    });

    // The policy the route audits read back off the mounted handler.
    expect(readOperationPolicy(guard)).toEqual({
      serverAction: false,
      auth: "bearer",
      operationId: "updateTeam",
      scope: TEAM_SCOPE,
      audience: "team",
    });
  });

  test("a handler that went through no policy declaration reads back as undeclared", () => {
    expect(readOperationPolicy((c: unknown) => c)).toBeUndefined();
    expect(readOperationPolicy("not a handler")).toBeUndefined();
  });
});

describe("operation span", () => {
  beforeEach(() => {
    spanAttributes.clear();
    vi.clearAllMocks();
  });

  test("tags a served operation with its policy, principal, and an ok outcome", async () => {
    const { status } = await call({ path: "/me", body: { name: "ok" } });

    expect(status).toBe(200);
    expect(Object.fromEntries(spanAttributes)).toEqual({
      "app.operation.surface": "public",
      "app.operation.id": "updateMe",
      "app.operation.transport": "api",
      "app.api.scope": ACCOUNT_SCOPE,
      "app.api.audience": "account",
      "app.api.principal_kind": "api_key",
      [OUTCOME_ATTRIBUTE]: "ok",
      "http.response.status_code": 200,
    });
    expect(fakeSpan.recordException).not.toHaveBeenCalled();
  });

  test("tags a guard refusal with its error code and records no exception", async () => {
    const { body } = await call({ path: "/me", scopes: [], body: {} });

    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe(body.code);
    expect(fakeSpan.recordException).not.toHaveBeenCalled();
  });

  test("tags a request with no principal", async () => {
    const { body } = await call({ path: "/me", body: {}, withoutCredential: true });

    expect(spanAttributes.get("app.api.principal_kind")).toBe("none");
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe(body.code);
  });

  test("tags a rejected body with its status class", async () => {
    const { status } = await call({ path: "/me", body: { wrong: "shape" } });

    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe(`${Math.floor(status / 100)}xx`);
    expect(spanAttributes.get("http.response.status_code")).toBe(status);
  });

  test("reads an expected handler error off the context and records no exception", async () => {
    const { status } = await call({ path: "/boom", method: "GET" });

    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe(HANDLER_ERROR_CODE);
    expect(spanAttributes.get("http.response.status_code")).toBe(status);
    expect(fakeSpan.recordException).not.toHaveBeenCalled();
  });

  test("records an unexpected handler error as an exception", async () => {
    const { status } = await call({ path: "/crash", method: "GET" });

    expect(status).toBeGreaterThanOrEqual(500);
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("INTERNAL_SERVER_ERROR");
    expect(fakeSpan.recordException).toHaveBeenCalledWith(
      expect.objectContaining({ name: expect.any(String) }),
    );
  });
});
