import { Hono } from "hono";
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { API_KEY_PREFIX_LIVE } from "@xsaas/app/config/constants.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { BearerPrincipalResolver } from "@xsaas/saas-server/modules/oauth/index.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";

const {
  enforceAnonRateLimitMock,
  fakeSpan,
  getApiKeyPrincipalMock,
  revalidateApiKeyPrincipalMock,
  principalFromBearerPropsMock,
  spanAttributes,
} = vi.hoisted(() => {
  const attributes = new Map<string, unknown>();
  const span = {
    isTraced: true,
    recordException: vi.fn(),
    setAttribute: vi.fn((key: string, value: unknown) => {
      attributes.set(key, value);

      return span;
    }),
    setAttributes: vi.fn(),
  };

  return {
    enforceAnonRateLimitMock: vi.fn(async () => null),
    fakeSpan: span,
    getApiKeyPrincipalMock: vi.fn(),
    revalidateApiKeyPrincipalMock: vi.fn(),
    principalFromBearerPropsMock: vi.fn(),
    spanAttributes: attributes,
  };
});

vi.mock("server-only", () => ({}));

// The problem mapper reaches the KV limiter through `with-rate-limit`; stubbing it keeps the
// Worker-only `cloudflare:workers` import out of a plain unit run.
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: vi.fn() }));

vi.mock("@xsaas/saas-cloudflare/runtime/rate-limit.ts", () => ({
  checkRateLimit: vi.fn(),
  resetRateLimit: vi.fn(),
}));

vi.mock("@xsaas/saas-server/runtime/http/middleware/rate-limit.ts", () => ({ enforceAnonRateLimit: enforceAnonRateLimitMock }));

vi.mock("@xsaas/saas-cloudflare/runtime/trace.ts", () => ({
  withSpan: ({ run }: { run: (span: typeof fakeSpan) => Promise<unknown> }) => run(fakeSpan),
  recordSpanException: vi.fn(),
}));

const { createApiAuth } = await import("@xsaas/saas-server/runtime/http/middleware/auth.ts");
const { getBearerPrincipal, runWithPrincipal } = await import("@xsaas/saas-server/runtime/operation/principal.ts");

const AUTH_OUTCOME_ATTRIBUTE = "app.api.auth.outcome";
const PRINCIPAL = {
  kind: "api-key",
  keyId: "akey_1",
  userId: "user_1",
  scopes: [],
} as unknown as ApiPrincipal;

describe("auth span outcome", () => {
  beforeEach(() => {
    spanAttributes.clear();
    vi.clearAllMocks();
    principalFromBearerPropsMock.mockResolvedValue(null);
    getApiKeyPrincipalMock.mockResolvedValue(null);
    revalidateApiKeyPrincipalMock.mockImplementation(async (principal: ApiPrincipal) => principal);
  });

  test("tags a request without a bearer header as missing", async () => {
    const { status } = await call({});

    expect(status).toBe(401);
    expect(spanAttributes.get(AUTH_OUTCOME_ATTRIBUTE)).toBe("missing");
  });

  test("tags a token that fails the format check as malformed", async () => {
    const { status } = await call({ token: "not-an-api-key" });

    expect(status).toBe(401);
    expect(getApiKeyPrincipalMock).not.toHaveBeenCalled();
    expect(spanAttributes.get(AUTH_OUTCOME_ATTRIBUTE)).toBe("malformed");
  });

  test("tags a well-formed key that resolves to nothing as invalid", async () => {
    const { secret } = await generateApiKey({ prefix: API_KEY_PREFIX_LIVE });

    const { status } = await call({ token: secret });

    expect(status).toBe(401);
    expect(spanAttributes.get(AUTH_OUTCOME_ATTRIBUTE)).toBe("invalid");
  });

  test("tags a key from the header and publishes its principal", async () => {
    const { secret } = await generateApiKey({ prefix: API_KEY_PREFIX_LIVE });
    getApiKeyPrincipalMock.mockResolvedValue(PRINCIPAL);

    const { status, body } = await call({ token: secret });

    expect(status).toBe(200);
    expect(body).toMatchObject({ published: true });
    expect(spanAttributes.get(AUTH_OUTCOME_ATTRIBUTE)).toBe("header");
  });

  test("tags a principal from provider props", async () => {
    principalFromBearerPropsMock.mockResolvedValue(PRINCIPAL);

    const props = { credentialKind: "api-key" };
    const { status, body } = await call({ props });

    expect(status).toBe(200);
    expect(body).toMatchObject({ published: true });
    expect(principalFromBearerPropsMock).toHaveBeenCalledWith(props);
    expect(getApiKeyPrincipalMock).not.toHaveBeenCalled();
    expect(spanAttributes.get(AUTH_OUTCOME_ATTRIBUTE)).toBe("props");
  });

  test("tags a principal inherited from in-process dispatch", async () => {
    const { status, body } = await runWithPrincipal(PRINCIPAL, () => call({}));

    expect(status).toBe(200);
    expect(body).toMatchObject({ published: true });
    expect(revalidateApiKeyPrincipalMock).toHaveBeenCalledWith(PRINCIPAL);
    expect(principalFromBearerPropsMock).not.toHaveBeenCalled();
    expect(spanAttributes.get(AUTH_OUTCOME_ATTRIBUTE)).toBe("inherited");
  });

  test("an inherited MCP principal is refused after revocation or feature-off", async () => {
    revalidateApiKeyPrincipalMock.mockResolvedValue(null);
    const { status } = await runWithPrincipal(PRINCIPAL, () => call({}));
    expect(status).toBe(401);
    expect(spanAttributes.get(AUTH_OUTCOME_ATTRIBUTE)).toBe("invalid");
    expect(principalFromBearerPropsMock).not.toHaveBeenCalled();
    expect(getApiKeyPrincipalMock).not.toHaveBeenCalled();
  });

  test("current grants replace a stale inherited MCP principal in the operation context", async () => {
    const refreshed = { ...PRINCIPAL, scopes: ["profile:read"] };
    revalidateApiKeyPrincipalMock.mockResolvedValue(refreshed);
    const { status, body } = await runWithPrincipal(PRINCIPAL, () => call({}));
    expect(status).toBe(200);
    expect(body).toMatchObject({ published: true, scopes: refreshed.scopes });
  });

  test.each(["props", "inherited"])("%s admission returns 503 on authoritative state failure", async (door) => {
    const error = new ActionError("SERVICE_UNAVAILABLE", "API Key admission is unavailable.");
    principalFromBearerPropsMock.mockRejectedValue(error);
    revalidateApiKeyPrincipalMock.mockRejectedValue(error);
    const { status, body } = door === "inherited"
      ? await runWithPrincipal(PRINCIPAL, () => call({})) : await call({});
    expect(status).toBe(503);
    expect(body).toMatchObject({ code: "SERVICE_UNAVAILABLE", status: 503 });
    expect(getApiKeyPrincipalMock).not.toHaveBeenCalled();
  });

  test("separate middleware instances retain their own injected resolver", async () => {
    const secondPrincipal = { ...PRINCIPAL, userId: "user_2" };
    const firstResolver = vi.fn<BearerPrincipalResolver>().mockResolvedValue(PRINCIPAL);
    const secondResolver = vi.fn<BearerPrincipalResolver>().mockResolvedValue(secondPrincipal);
    const first = authenticatedApp(firstResolver);
    const second = authenticatedApp(secondResolver);
    const props = { credentialKind: "api-key" };
    const ctx = { props, waitUntil: () => undefined, passThroughOnException: () => undefined };

    for (const [app, userId] of [[first, PRINCIPAL.userId], [second, secondPrincipal.userId], [first, PRINCIPAL.userId]] as const) {
      const response = await app.fetch(new Request("https://example.test/"), {}, ctx);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ published: true, userId });
    }
    expect(firstResolver).toHaveBeenCalledTimes(2);
    expect(secondResolver).toHaveBeenCalledExactlyOnceWith(props);
    expect(getApiKeyPrincipalMock).not.toHaveBeenCalled();
  });
});

function authenticatedApp(resolveBearerPrincipal: BearerPrincipalResolver) {
  const app = new Hono<ApiEnv>();
  app.use("*", createApiAuth({
    resolveBearerPrincipal,
    getApiKeyPrincipal: getApiKeyPrincipalMock,
    revalidateApiKeyPrincipal: revalidateApiKeyPrincipalMock,
  }));
  // The handler must see the same principal in the context and in the ALS the services read.
  app.get("/", (c) => c.json({
    published: getBearerPrincipal() === c.get("principal"),
    userId: c.get("principal").userId,
    scopes: c.get("principal").scopes,
  }));

  return app;
}

async function call({ token, props = {} }: { token?: string; props?: unknown }) {
  const app = authenticatedApp(principalFromBearerPropsMock);
  const request = new Request("http://localhost/", {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  const ctx = { props, waitUntil: () => undefined, passThroughOnException: () => undefined };
  const response = await app.fetch(request, {}, ctx);
  const body: Record<string, unknown> = await response.json();

  return { status: response.status, body };
}
