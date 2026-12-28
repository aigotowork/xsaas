/** @aiPurpose Verify the native public docs search boundary preserves its links, cache policy and query semantics. */
import { Hono } from "hono";
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { API_BASE_PATH, SITE_URL } from "@xsaas/app/config/constants.ts";
import { DOCS_SEARCH_CACHE_CONTROL } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { CACHE_TAGS } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { DOCS_SLUG } from "@xsaas/saas-server/modules/cms/navigation/index.ts";
import type { DocsReader } from "@xsaas/saas-server/modules/content/docs/index.ts";

const { searchDocsMock, consumeRateLimitMock } = vi.hoisted(() => ({ searchDocsMock: vi.fn<DocsReader["search"]>(), consumeRateLimitMock: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: vi.fn().mockResolvedValue(null) }));
vi.mock("@xsaas/saas-server/runtime/http/middleware/rate-limit.ts", () => ({ authedRateLimit: (_c: unknown, next: () => Promise<void>) => next() }));
vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", () => ({
  RATE_LIMITS: { DOCS_SEARCH: {} },
  RateLimitError: class extends Error {},
  consumeRateLimit: consumeRateLimitMock,
}));

const { createContractRoutes } = await import("@xsaas/saas-server/runtime/http/runtime/contracts/contract-routes.ts");
const { createApiOperation } = await import("@xsaas/saas-server/runtime/http/runtime/operation.ts");
const { problemJsonErrorHandler } = await import("@xsaas/saas-server/runtime/http/middleware/problem-json.ts");
const { publicContentRouter } = await import("@xsaas/saas-server/runtime/http/routes/content.ts");

const apiOperation = createApiOperation({
  authenticate: (_c, next) => next(),
  readCookieSession: async () => null,
  isLiveAdmin: async () => false,
  createAnalyticsAttribution: () => async () => ({ sourceSurface: "web", contextId: null }),
});
const app = new Hono<ApiEnv>().basePath(API_BASE_PATH);
app.onError(problemJsonErrorHandler);
app.route("/", createContractRoutes({
  router: publicContentRouter,
  basePath: API_BASE_PATH,
  guard: apiOperation,
  createContext: async () => ({ docs: { search: searchDocsMock } }),
}));

beforeEach(() => {
  searchDocsMock.mockReset().mockResolvedValue([]);
  consumeRateLimitMock.mockReset().mockResolvedValue(null);
});

describe(`GET ${API_BASE_PATH}/docs/search`, () => {
  // The edge stores the answer, so a docs publish reaches it only through this tag.
  test("tags the stored answer with the docs search collection", async () => {
    const response = await app.request(`${SITE_URL}${API_BASE_PATH}/docs/search?q=billing`);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(DOCS_SEARCH_CACHE_CONTROL);
    expect(response.headers.get("cache-tag")).toBe(CACHE_TAGS.cmsSearchCollection(DOCS_SLUG));
  });

  test("returns absolute links and applies the shared query defaults with one quota charge", async () => {
    const result = { entryId: "entry", title: "A search result", slug: "result", seoDescription: null, resolvedPath: "/docs/result", snippet: "A matching passage" };
    searchDocsMock.mockResolvedValue([result]);

    const response = await app.request(`${SITE_URL}${API_BASE_PATH}/docs/search?q=%20billing%20`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ results: [{ ...result, resolvedPath: new URL(result.resolvedPath, SITE_URL).toString() }] });
    expect(searchDocsMock).toHaveBeenCalledExactlyOnceWith({ query: "billing", limit: 8, locale: DEFAULT_LOCALE });
    expect(consumeRateLimitMock).toHaveBeenCalledTimes(1);
  });

  test("accepts the existing maximum result limit", async () => {
    const response = await app.request(`${SITE_URL}${API_BASE_PATH}/docs/search?q=billing&limit=20`);

    expect(response.status).toBe(200);
    expect(searchDocsMock).toHaveBeenCalledExactlyOnceWith({ query: "billing", limit: 20, locale: DEFAULT_LOCALE });
  });

  test("invalid queries return a machine problem before searching", async () => {
    const response = await app.request(`${SITE_URL}${API_BASE_PATH}/docs/search?q=billing&limit=21`);

    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toBe("application/problem+json");
    expect(await response.json()).toMatchObject({ code: "INPUT_PARSE_ERROR" });
    expect(searchDocsMock).not.toHaveBeenCalled();
    expect(response.headers.get("cache-control")).not.toBe(DOCS_SEARCH_CACHE_CONTROL);
  });

  test("keeps an unavailable native source distinct from an empty successful search", async () => {
    searchDocsMock.mockRejectedValue(new Error("Docs search source unavailable"));

    const response = await app.request(`${SITE_URL}${API_BASE_PATH}/docs/search?q=billing`);

    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toBe("application/problem+json");
    expect(response.headers.get("cache-control")).not.toBe(DOCS_SEARCH_CACHE_CONTROL);
    expect(response.headers.get("cache-tag")).not.toBe(CACHE_TAGS.cmsSearchCollection(DOCS_SLUG));
    expect(searchDocsMock).toHaveBeenCalledExactlyOnceWith({ query: "billing", limit: 8, locale: DEFAULT_LOCALE });
  });
});
