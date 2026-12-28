import { Hono } from "hono";
import { afterEach, expect, test, vi } from "vitest";
import type { ApiEnv } from "../../types";
import { invocationDiagnostics } from "../../middleware/invocation";
import { problemJsonErrorHandler } from "../../middleware/problem-json";
import { dispatchContract } from "./lazy-dispatch";
import { invocationDiagnosticSchema } from "@xsaas/saas-server/contracts/invocation-diagnostic.ts";

vi.mock("server-only", () => ({}));

afterEach(() => vi.restoreAllMocks());

test("early module failure has canonical identity before operation admission and ignores caller correlation", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const app = new Hono<ApiEnv>();
  app.use("*", invocationDiagnostics);
  app.onError(problemJsonErrorHandler);
  const failure = new Error("module acquisition failed");
  const load = vi.fn(async () => { throw failure; });
  app.post("/fixture", (c) => dispatchContract({ c, load, domain: "public:fixture", operationId: "fixtureRead" }));
  const response = await app.request("/fixture", { method: "POST", headers: { "x-request-id": "caller-forged" } });
  expect(response.status).toBe(500);
  const body = await response.json();
  const diagnostic = invocationDiagnosticSchema.parse(body);
  expect(diagnostic).toMatchObject({ phase: "module", requestId: response.headers.get("x-request-id") });
  expect(diagnostic.requestId).not.toBe("caller-forged");
  expect(log).toHaveBeenCalledOnce();
  expect(JSON.parse(String(log.mock.calls[0][1]))).toMatchObject({
    operationId: "fixtureRead", domain: "public:fixture", phase: "module", stack: expect.stringContaining("lazy-dispatch.test.ts"),
  });
  expect(load).toHaveBeenCalledOnce();
});
