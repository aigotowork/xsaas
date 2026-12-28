/** @aiPurpose Keep database authorization and request guards ahead of every D1 execution. */
import { beforeEach, expect, test, vi } from "vitest";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

const mocks = vi.hoisted(() => ({
  cookie: vi.fn(),
  admin: vi.fn(),
  execute: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({ requireCookieSession: mocks.cookie, requireAdmin: mocks.admin }));
vi.mock("@xsaas/saas-server/composition/admin/database-studio.ts", () => ({ createApplicationDatabaseStudio: () => ({ execute: mocks.execute }) }));

import { POST } from "./route";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.admin.mockResolvedValue({ user: { id: "admin" } });
  mocks.execute.mockResolvedValue({ rows: [{ value: 1 }], rowsRead: 0, rowsWritten: 0 });
});

test("anonymous and member requests never reach the database", async () => {
  mocks.cookie.mockRejectedValueOnce(new ActionError("NOT_AUTHORIZED", "no session"));
  expect((await POST(request())).status).toBe(401);
  expect(mocks.admin).not.toHaveBeenCalled();
  mocks.admin.mockRejectedValueOnce(new ActionError("FORBIDDEN", "member"));
  expect((await POST(request())).status).toBe(403);
  expect(mocks.execute).not.toHaveBeenCalled();
});

test("cross-origin and malformed requests never reach the database", async () => {
  expect((await POST(request({ origin: "https://untrusted.example" }))).status).toBe(403);
  expect((await POST(request({ body: "not json" }))).status).toBe(400);
  expect((await POST(request({ body: JSON.stringify({ procedure: "query", query: { sql: "SELECT 1", parameters: Array(101).fill(1) } }) }))).status).toBe(400);
  expect((await POST(request({ body: "x".repeat(262_145) }))).status).toBe(413);
  expect(mocks.execute).not.toHaveBeenCalled();
});

test("an administrator receives the vendor result shape without caching", async () => {
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual([null, [{ value: 1 }]]);
  expect(mocks.execute).toHaveBeenCalledOnce();
});

function request({ origin = "https://app.example", body = JSON.stringify({ procedure: "query", query: { sql: "SELECT 1 AS value", parameters: [] } }) }: { origin?: string; body?: string } = {}) {
  return new Request("https://app.example/admin/database/query", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body,
  });
}
