/** @aiPurpose Verify that framework metadata acquisition stays outside generic Worker binding reads. */
import { beforeEach, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("react", () => ({ cache: <T>(read: T) => read }));
const fixtures = vi.hoisted(() => ({ headers: vi.fn(), env: { KV_STORE: { binding: "selected" } } }));
vi.mock("next/headers", () => ({ headers: fixtures.headers }));
vi.mock("cloudflare:workers", () => ({ env: fixtures.env }));

import { getCloudflareContext as getWorkerContext } from "@xsaas/saas-cloudflare/runtime/cloudflare-context.ts";
import { getCloudflareContext } from "./cloudflare-context.ts";

beforeEach(() => vi.clearAllMocks());

test("cron, queue and HTTP binding reads do not attempt a framework request", async () => {
  const context = await getWorkerContext();
  expect(context.env).toBe(fixtures.env);
  expect(context.cf).toBeUndefined();
  expect(fixtures.headers).not.toHaveBeenCalled();
});

test("the framework adapter reads only the current request's forwarded metadata", async () => {
  fixtures.headers.mockResolvedValueOnce(new Headers({ __INTERNAL_CF_IPCITY: "Lisboa" }));
  expect((await getCloudflareContext()).cf).toEqual({ city: "Lisboa" });
  fixtures.headers.mockResolvedValueOnce(new Headers());
  expect((await getCloudflareContext()).cf).toBeUndefined();
});

test("unavailable App Router headers retain the runtime binding fallback", async () => {
  fixtures.headers.mockRejectedValueOnce(new Error("No App Router request scope"));
  expect(await getCloudflareContext()).toMatchObject({ env: fixtures.env });
});
