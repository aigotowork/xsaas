/** @aiPurpose Keep relocated domain query discovery usable without eagerly acquiring a D1 session. */
import { expect, test, vi } from "vitest";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { bindStoredDatabaseQueries } from "./queries";

vi.mock("server-only", () => ({}));

test("discovers native domain repositories and describes them without database acquisition", () => {
  const getDatabase = vi.fn<() => ReturnType<typeof getDB>>(() => { throw new Error("metadata must not acquire D1"); });
  const clock = { now: () => new Date(0), monotonic: () => 0, createId: () => "inspection" };
  const queries = bindStoredDatabaseQueries({ getDatabase, clock });
  const ids = queries.map((query) => query.id);
  expect(ids).toEqual(expect.arrayContaining(["team-members", "notification-inbox", "scheduled-jobs"]));
  expect(new Set(ids).size).toBe(ids.length);
  for (const query of queries) {
    expect(query.source).toMatch(/^packages\/saas-server\/src\/modules\/[^/]+\/repository\/inspection\.ts$/);
    expect(query.describe().outputs.length).toBeGreaterThan(0);
  }
  expect(getDatabase).not.toHaveBeenCalled();
});

test("invalid query parameters fail before the resource supplier runs", async () => {
  const getDatabase = vi.fn<() => ReturnType<typeof getDB>>(() => { throw new Error("invalid input acquired D1"); });
  const queries = bindStoredDatabaseQueries({ getDatabase,
    clock: { now: () => new Date(0), monotonic: () => 0, createId: () => "inspection" } });
  const query = queries.find((item) => item.id === "team-members");
  if (!query) {
    throw new Error("team repository inspection is missing");
  }
  await expect(query.read({ parameters: { teamId: "" } })).rejects.toThrow();
  expect(getDatabase).not.toHaveBeenCalled();
});
