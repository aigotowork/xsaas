import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { ADMIN_API_BASE_PATH, API_BASE_PATH, API_OPENAPI_SPEC_PATH, ADMIN_MCP_PATH, API_V1_BASE_PATH, MCP_PATH, OAUTH_TOKEN_PATH } from "@xsaas/app/config/constants.ts";
import { EDGE_HTML_CACHE_HEADER, EDGE_HTML_CACHE_STATUS } from "@xsaas/saas-server/runtime/policy/cache/edge-html-cache.ts";
import type { ApiGatewayOptions } from "@xsaas/saas-server/runtime/http/types.ts";
import { __INTERNAL_TRUSTED_REQUEST_PROTOCOL_HEADER } from "@xsaas/saas-server/runtime/utils/http/request-protocol.ts";
import { __INTERNAL_TRUSTED_CLIENT_IP_HEADER } from "@xsaas/saas-server/runtime/utils/http/trusted-client-ip.ts";

const {
  apiGatewayFetchMock,
  createHttpApplicationMock,
  createPublicApplicationMock,
  enteredSpans,
  fakeSpan,
  innerFetchMock,
  publicApi,
  readEdgeHtmlPageMock,
  resolveEdgeHtmlCacheEntryMock,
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
    setAttributes: vi.fn((values: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(values)) {
        attributes.set(key, value);
      }

      return span;
    }),
  };

  const apiGatewayFetchMock = vi.fn();
  const publicApi = { fetch: vi.fn() };
  return {
    apiGatewayFetchMock,
    createHttpApplicationMock: vi.fn((__options: Pick<ApiGatewayOptions, "publicApi" | "authenticateBearer">) => ({ fetch: apiGatewayFetchMock })),
    createPublicApplicationMock: vi.fn(() => ({ api: publicApi, mcp: { fetch: vi.fn() } })),
    enteredSpans: [] as string[],
    fakeSpan: span,
    innerFetchMock: vi.fn<(request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>>(),
    publicApi,
    readEdgeHtmlPageMock: vi.fn(),
    resolveEdgeHtmlCacheEntryMock: vi.fn(),
    spanAttributes: attributes,
  };
});

vi.mock("server-only", () => ({}));

// Pass-through, like the runtime: the callback runs at once and its result is the span's result.
vi.mock("cloudflare:workers", () => ({
  tracing: {
    enterSpan: (name: string, callback: (span: unknown, ...args: unknown[]) => unknown, ...args: unknown[]) => {
      enteredSpans.push(name);

      return callback(fakeSpan, ...args);
    },
  },
}));

vi.mock("vinext/server/fetch-handler", () => ({
  default: { fetch: innerFetchMock },
}));

vi.mock("@xsaas/saas-server/composition/http.ts", () => ({
  createHttpApplication: createHttpApplicationMock,
}));
vi.mock("@xsaas/saas-server/composition/public.ts", () => ({
  createPublicApplication: createPublicApplicationMock,
}));
vi.mock("@xsaas/saas-server/runtime/http/openapi/document.ts", () => ({
  apiDocumentResponse: () => new Response("openapi"),
}));

// The real provider needs the Workers runtime. Every request here falls through to the app.
vi.mock("@cloudflare/workers-oauth-provider", () => ({
  OAuthProvider: vi.fn(function oauthProvider(options: {
    defaultHandler: { fetch: (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response> };
  }) {
    return {
      fetch: (request: Request, env: Env, ctx: ExecutionContext) =>
        options.defaultHandler.fetch(request, env, ctx),
    };
  }),
}));

vi.mock("@xsaas/saas-cloudflare/composition/edge.ts", () => ({
  createApplicationEdgeHtmlCache: () => ({
    readPage: readEdgeHtmlPageMock,
    resolveEntry: resolveEdgeHtmlCacheEntryMock,
    storePage: ({ response }: { response: Response }) => response,
  }),
}));

const { default: worker } = await import("../worker-entrypoint");

const REQUEST_SPAN_NAME = "app.request";
const EDGE_HTML_CACHE_LOOKUP_SPAN_NAME = "app.edge_html_cache.lookup";
const ROUTE_KIND_ATTRIBUTE = "app.route.kind";

describe("worker request span", () => {
  beforeEach(() => {
    resolveEdgeHtmlCacheEntryMock.mockReturnValue(null);
  });

  afterEach(() => {
    enteredSpans.length = 0;
    spanAttributes.clear();
    vi.clearAllMocks();
  });

  test("public OpenAPI GET/HEAD bypass both lazy application graphs", async () => {
    for (const method of ["GET", "HEAD"]) {
      const response = await worker.fetch(new Request(`https://example.test${API_OPENAPI_SPEC_PATH}`, { method }), {} as Env, {
        props: {}, waitUntil: () => undefined,
      } as unknown as ExecutionContext);
      expect(response.status).toBe(200);
    }
    expect(createPublicApplicationMock).not.toHaveBeenCalled();
    expect(createHttpApplicationMock).not.toHaveBeenCalled();
    expect(innerFetchMock).not.toHaveBeenCalled();
  });

  test("failed HTTP composition retries and concurrent callers share the same public API", async () => {
    const failure = new Error("http_initialization_failed");
    createHttpApplicationMock.mockImplementationOnce(() => {
      throw failure;
    });
    const failedResponse = await fetchPath(`${API_V1_BASE_PATH}/teams`);
    expect(failedResponse.status).toBe(500);
    expect(failedResponse.headers.get("content-type")).toBe("application/problem+json");
    expect(await failedResponse.json()).toMatchObject({ code: "INTERNAL_SERVER_ERROR", phase: "module", requestId: failedResponse.headers.get("x-request-id") });
    expect(fakeSpan.recordException).toHaveBeenCalledWith(expect.objectContaining({ name: failure.name, message: failure.message }));
    apiGatewayFetchMock.mockResolvedValue(new Response("gateway"));

    const responses = await Promise.all([fetchPath(`${API_V1_BASE_PATH}/teams`), fetchPath(`${API_BASE_PATH}/public-config`)]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(createPublicApplicationMock).toHaveBeenCalledOnce();
    expect(createHttpApplicationMock).toHaveBeenCalledTimes(2);
    for (const [options] of createHttpApplicationMock.mock.calls) {
      expect(options.publicApi).toBe(publicApi);
      expect(options.authenticateBearer).toEqual(expect.any(Function));
    }
    expect(apiGatewayFetchMock).toHaveBeenCalledTimes(2);
  });

  test.each([
    ["page", "/"],
    ["api", `${API_V1_BASE_PATH}/teams`],
    ["mcp", MCP_PATH],
    ["admin_api", `${ADMIN_API_BASE_PATH}/users`],
    ["admin_mcp", ADMIN_MCP_PATH],
    ["oauth", OAUTH_TOKEN_PATH],
  ])("returns the app response unchanged and tags the %s route kind", async (kind, pathname) => {
    const appResponse = new Response("ok", { status: 202 });
    const isApiRequest = pathname === API_BASE_PATH || pathname.startsWith(`${API_BASE_PATH}/`);
    const selectedFetch = isApiRequest ? apiGatewayFetchMock : innerFetchMock;
    const otherFetch = isApiRequest ? innerFetchMock : apiGatewayFetchMock;
    selectedFetch.mockResolvedValue(appResponse);

    const response = await fetchPath(pathname);

    expect(response).toBe(appResponse);
    expect(selectedFetch).toHaveBeenCalledOnce();
    expect(otherFetch).not.toHaveBeenCalled();
    expect(enteredSpans[0]).toBe(REQUEST_SPAN_NAME);
    expect(spanAttributes.get(ROUTE_KIND_ATTRIBUTE)).toBe(kind);
    expect(spanAttributes.get("http.request.method")).toBe("GET");
    expect(spanAttributes.get("http.response.status_code")).toBe(appResponse.status);
  });

  test("tags an edge short-circuit without calling the app", async () => {
    const response = await fetchPath("/_worker/health");

    expect(response.ok).toBe(true);
    expect(innerFetchMock).not.toHaveBeenCalled();
    expect(spanAttributes.get(ROUTE_KIND_ATTRIBUTE)).toBe("edge");
  });

  test("serves /_worker/ready as an edge route with no-store and 200/503 status", async () => {
    const healthyEnv = {
      D1_DB: {
        prepare: () => ({ first: async () => ({ 1: 1 }) }),
      },
      KV_STORE: {
        get: async () => null,
      },
    } as unknown as Env;
    const healthy = await worker.fetch(
      new Request("https://example.com/_worker/ready"),
      healthyEnv,
      { props: {}, waitUntil: () => undefined } as unknown as ExecutionContext,
    );

    expect(healthy.status).toBe(200);
    expect(healthy.headers.get("cache-control")).toBe("no-store");
    await expect(healthy.json()).resolves.toEqual({ ok: true, checks: { d1: "ok", kv: "ok" } });
    expect(innerFetchMock).not.toHaveBeenCalled();
    expect(spanAttributes.get(ROUTE_KIND_ATTRIBUTE)).toBe("edge");

    spanAttributes.clear();
    const unhealthy = await fetchPath("/_worker/ready");

    expect(unhealthy.status).toBe(503);
    expect(unhealthy.headers.get("cache-control")).toBe("no-store");
    await expect(unhealthy.json()).resolves.toEqual({ ok: false, checks: { d1: "unconfigured", kv: "unconfigured" } });
    expect(innerFetchMock).not.toHaveBeenCalled();
    expect(spanAttributes.get(ROUTE_KIND_ATTRIBUTE)).toBe("edge");
  });

  test("the lazy framework handler preserves request content and context while normalizing trusted headers", async () => {
    const controller = new AbortController();
    const request = new Request("https://example.test/dashboard", {
      method: "POST",
      body: "original-action-body",
      signal: controller.signal,
      headers: {
        cookie: "session=native",
        "cf-connecting-ip": "192.0.2.1",
        "x-forwarded-for": "198.51.100.1",
        [__INTERNAL_TRUSTED_CLIENT_IP_HEADER]: "198.51.100.2",
        [__INTERNAL_TRUSTED_REQUEST_PROTOCOL_HEADER]: "http",
      },
    });
    const bindings = {} as Env;
    const context = { props: {}, waitUntil: () => undefined } as unknown as ExecutionContext;
    const response = new Response("cookie handler");
    innerFetchMock.mockResolvedValueOnce(response);

    expect(await worker.fetch(request, bindings, context)).toBe(response);
    expect(innerFetchMock).toHaveBeenCalledOnce();
    const [forwarded, forwardedBindings, forwardedContext] = innerFetchMock.mock.calls[0];
    expect(forwarded).not.toBe(request);
    expect(forwardedBindings).toBe(bindings);
    expect(forwardedContext).toBe(context);
    expect(forwarded.url).toBe(request.url);
    expect(forwarded.method).toBe(request.method);
    expect(forwarded.headers.get("cookie")).toBe("session=native");
    expect(await forwarded.text()).toBe("original-action-body");
    expect(forwarded.headers.get(__INTERNAL_TRUSTED_CLIENT_IP_HEADER)).toBe("192.0.2.1");
    expect(forwarded.headers.get(__INTERNAL_TRUSTED_REQUEST_PROTOCOL_HEADER)).toBe("https");
    expect(forwarded.headers.has("cf-connecting-ip")).toBe(false);
    expect(forwarded.headers.has("x-forwarded-for")).toBe(false);
    expect(request.headers.get(__INTERNAL_TRUSTED_CLIENT_IP_HEADER)).toBe("198.51.100.2");
    expect(request.headers.get(__INTERNAL_TRUSTED_REQUEST_PROTOCOL_HEADER)).toBe("http");
    controller.abort();
    expect(forwarded.signal.aborted).toBe(true);
    expect(apiGatewayFetchMock).not.toHaveBeenCalled();
  });

  test("gateway cookie requests use the native HTTP application", async () => {
    const response = new Response("gateway");
    apiGatewayFetchMock.mockResolvedValueOnce(response);

    expect(await fetchPath(`${API_BASE_PATH}/get-session`)).toBe(response);
    expect(innerFetchMock).not.toHaveBeenCalled();
  });

  test("puts the edge HTML cache lookup in a child span and records a hit", async () => {
    resolveEdgeHtmlCacheEntryMock.mockReturnValue({});
    readEdgeHtmlPageMock.mockResolvedValue(
      new Response("<p>stored</p>", { headers: { "content-type": "text/html; charset=utf-8" } }),
    );

    const response = await fetchPath("/");

    expect(response.headers.get(EDGE_HTML_CACHE_HEADER)).toBe(EDGE_HTML_CACHE_STATUS.HIT);
    expect(innerFetchMock).not.toHaveBeenCalled();
    expect(enteredSpans).toEqual([REQUEST_SPAN_NAME, EDGE_HTML_CACHE_LOOKUP_SPAN_NAME]);
    expect(spanAttributes.get("app.edge_html_cache")).toBe(EDGE_HTML_CACHE_STATUS.HIT);
  });

  test("records an API exception and returns a correlated safe problem", async () => {
    const failure = new Error("render failed");
    apiGatewayFetchMock.mockRejectedValue(failure);

    const response = await fetchPath(`${API_V1_BASE_PATH}/teams`);
    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toBe("application/problem+json");
    const body = await response.json();
    expect(body).toMatchObject({ status: 500, code: "INTERNAL_SERVER_ERROR", requestId: response.headers.get("x-request-id") });
    expect(response.headers.get("x-request-id")).toMatch(/^[\w-]+$/);
    expect(JSON.stringify(body)).not.toContain(failure.message);
    expect(apiGatewayFetchMock).toHaveBeenCalledOnce();
    expect(innerFetchMock).not.toHaveBeenCalled();
    expect(fakeSpan.recordException).toHaveBeenCalledWith(
      expect.objectContaining({ name: failure.name, message: failure.message }),
    );
  });

  test("records a page exception and preserves the framework throw", async () => {
    const failure = new Error("page render failed");
    innerFetchMock.mockRejectedValueOnce(failure);
    await expect(fetchPath("/")).rejects.toBe(failure);
    expect(innerFetchMock).toHaveBeenCalledOnce();
    expect(apiGatewayFetchMock).not.toHaveBeenCalled();
    expect(fakeSpan.recordException).toHaveBeenCalledWith(expect.objectContaining({ name: failure.name, message: failure.message }));
  });
});

function fetchPath(pathname: string): Promise<Response> {
  return worker.fetch(
    new Request(`https://example.com${pathname}`),
    {} as Env,
    { props: {}, waitUntil: () => undefined } as unknown as ExecutionContext,
  );
}
