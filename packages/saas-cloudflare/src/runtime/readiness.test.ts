/** @aiPurpose Pin Worker readiness probe status, timeouts, HEAD handling and error redaction. */
import { describe, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { checkWorkerReadiness, readinessResponse, type ReadinessEnv } from "./readiness.ts";

function healthyEnv(): ReadinessEnv {
  return {
    D1_DB: {
      prepare: vi.fn(() => ({
        first: vi.fn().mockResolvedValue({ 1: 1 }),
      })),
    },
    KV_STORE: {
      get: vi.fn().mockResolvedValue(null),
    },
  };
}

describe("worker readiness probe", () => {
  test("returns 200 and ok checks when D1 and KV succeed", async () => {
    const response = await readinessResponse({ env: healthyEnv(), method: "GET" });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toBe("application/json");
    await expect(response.json()).resolves.toEqual({
      ok: true,
      checks: { d1: "ok", kv: "ok" },
    });
  });

  test("returns 503 on D1 failure without leaking raw error details", async () => {
    const secretError = "D1_SECRET_INTERNAL_TOKEN_12345";
    const env: ReadinessEnv = {
      ...healthyEnv(),
      D1_DB: {
        prepare: () => ({
          first: () => Promise.reject(new Error(secretError)),
        }),
      },
    };

    const response = await readinessResponse({ env, method: "GET" });
    const text = await response.text();

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(text).not.toContain(secretError);
    expect(JSON.parse(text)).toEqual({
      ok: false,
      checks: { d1: "failed", kv: "ok" },
    });
  });

  test("returns 503 on KV failure without leaking raw error details", async () => {
    const secretError = "KV_SECRET_INTERNAL_FAILURE_98765";
    const env: ReadinessEnv = {
      ...healthyEnv(),
      KV_STORE: {
        get: () => Promise.reject(new Error(secretError)),
      },
    };

    const response = await readinessResponse({ env, method: "GET" });
    const text = await response.text();

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(text).not.toContain(secretError);
    expect(JSON.parse(text)).toEqual({
      ok: false,
      checks: { d1: "ok", kv: "failed" },
    });
  });

  test("returns 200 when D1 is ok and KV is unconfigured", async () => {
    const env: ReadinessEnv = {
      D1_DB: healthyEnv().D1_DB,
    };

    const response = await readinessResponse({ env, method: "GET" });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      checks: { d1: "ok", kv: "unconfigured" },
    });
  });

  test("returns 503 when D1 is unconfigured", async () => {
    const env: ReadinessEnv = {
      KV_STORE: healthyEnv().KV_STORE,
    };

    const response = await readinessResponse({ env, method: "GET" });

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      checks: { d1: "unconfigured", kv: "ok" },
    });
  });

  test("returns 503 when a binding probe times out", async () => {
    const env: ReadinessEnv = {
      D1_DB: {
        prepare: () => ({
          first: () => new Promise(() => {}),
        }),
      },
      KV_STORE: healthyEnv().KV_STORE,
    };

    const result = await checkWorkerReadiness({ env, timeoutMs: 20 });
    expect(result).toEqual({
      ok: false,
      checks: { d1: "failed", kv: "ok" },
    });

    const response = await readinessResponse({ env, method: "GET", timeoutMs: 20 });
    expect(response.status).toBe(503);
  });

  test("HEAD returns empty body with 200 when healthy and 503 when unhealthy", async () => {
    const okResponse = await readinessResponse({ env: healthyEnv(), method: "HEAD" });
    expect(okResponse.status).toBe(200);
    expect(okResponse.headers.get("cache-control")).toBe("no-store");
    expect(okResponse.headers.get("content-type")).toBe("application/json");
    await expect(okResponse.text()).resolves.toBe("");

    const failingResponse = await readinessResponse({
      env: {
        D1_DB: {
          prepare: () => ({
            first: () => Promise.reject(new Error("db down")),
          }),
        },
      },
      method: "HEAD",
    });
    expect(failingResponse.status).toBe(503);
    expect(failingResponse.headers.get("cache-control")).toBe("no-store");
    await expect(failingResponse.text()).resolves.toBe("");
  });
});
