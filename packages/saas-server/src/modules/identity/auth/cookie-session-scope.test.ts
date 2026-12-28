/** @aiPurpose Preserve browser identity isolation across overlapping HTTP calls, nested scopes and bearer admission. */
import { expect, test, vi } from "vitest";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";
import { runWithPrincipal, type ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { createCurrentSessionReader } from "./session-reader";
import { getScopedCookieSessionReader, runWithCookieSession } from "./cookie-session-scope";

vi.mock("server-only", () => ({}));

test("an explicitly anonymous HTTP session never falls back to framework cookies", async () => {
  const fallback = vi.fn(async () => session("framework-user"));
  const activity = vi.fn();
  const read = createCurrentSessionReader({ readCookieSession: fallback, touchUserLastActiveAt: activity });
  const result = await runWithCookieSession({ readSession: async () => null, run: read });
  expect(result).toBeNull();
  expect(fallback).not.toHaveBeenCalled();
  expect(activity).not.toHaveBeenCalled();
  expect(getScopedCookieSessionReader()).toBeUndefined();
});

test("a reader constructed before HTTP admission resolves the active invocation each time", async () => {
  const fallback = vi.fn(async () => null);
  const activity = vi.fn();
  const read = createCurrentSessionReader({ readCookieSession: fallback, touchUserLastActiveAt: activity });
  const outer = session("outer");
  const inner = session("inner");
  await runWithCookieSession({ readSession: async () => outer, run: async () => {
    expect(await read()).toEqual(outer);
    expect(await runWithCookieSession({ readSession: async () => inner, run: read })).toEqual(inner);
    expect(await read()).toEqual(outer);
  } });
  expect(activity.mock.calls).toEqual([["outer"], ["inner"], ["outer"]]);
  expect(await read()).toBeNull();
  expect(fallback).toHaveBeenCalledTimes(1);
});

test("overlapping requests keep separate cookie readers and activity actors", async () => {
  const entered = deferred();
  const release = deferred();
  const firstSession = session("first");
  const secondSession = session("second");
  const fallback = vi.fn(async () => null);
  const activity = vi.fn();
  const read = createCurrentSessionReader({ readCookieSession: fallback, touchUserLastActiveAt: activity });
  const first = runWithCookieSession({ readSession: async () => {
    entered.resolve();
    await release.promise;
    return firstSession;
  }, run: read });
  await entered.promise;
  const second = runWithCookieSession({ readSession: async () => secondSession, run: read });
  release.resolve();
  expect(await Promise.all([first, second])).toEqual([firstSession, secondSession]);
  expect(fallback).not.toHaveBeenCalled();
  expect(activity.mock.calls.map(([userId]) => userId).sort()).toEqual(["first", "second"]);
  expect(getScopedCookieSessionReader()).toBeUndefined();
});

test("bearer authority wins without reading browser identity or stamping browser activity", async () => {
  const cookie = session("cookie-owner");
  const principal: ApiPrincipal = { kind: "api-key", keyId: "key", userId: "bearer-owner",
    user: { ...cookie.user, id: "bearer-owner" }, teams: [], scopes: [], audience: { type: "personal" } };
  const cookieReader = vi.fn(async () => cookie);
  const fallback = vi.fn(async () => null);
  const activity = vi.fn();
  const read = createCurrentSessionReader({ readCookieSession: fallback, touchUserLastActiveAt: activity });
  const result = await runWithCookieSession({ readSession: cookieReader,
    run: () => runWithPrincipal(principal, read) });
  expect(result).toMatchObject({ kind: "bearer", userId: "bearer-owner" });
  expect(cookieReader).not.toHaveBeenCalled();
  expect(fallback).not.toHaveBeenCalled();
  expect(activity).not.toHaveBeenCalled();
});

test("a failed trusted session read propagates and releases its invocation scope", async () => {
  const fallback = vi.fn(async () => null);
  const activity = vi.fn();
  const read = createCurrentSessionReader({ readCookieSession: fallback, touchUserLastActiveAt: activity });
  await expect(runWithCookieSession({ readSession: async () => { throw new Error("session store unavailable"); }, run: read }))
    .rejects.toThrow("session store unavailable");
  expect(fallback).not.toHaveBeenCalled();
  expect(activity).not.toHaveBeenCalled();
  expect(getScopedCookieSessionReader()).toBeUndefined();
});

function session(userId: string): CookieSession {
  const now = new Date("2026-11-01T00:00:00.000Z");
  return { kind: "cookie", id: `session-${userId}`, userId, createdAt: now.getTime(), expiresAt: now.getTime() + 60_000,
    user: { id: userId, email: `${userId}@example.test`, firstName: null, lastName: null, role: "user", emailVerified: true,
      emailVerifiedAt: now, avatar: null, preferredLocale: null, createdAt: now, updatedAt: now, bannedAt: null }, teams: [] };
}

function deferred(): { promise: Promise<void>; resolve(): void } {
  let resolve = () => {};
  const promise = new Promise<void>((complete) => { resolve = complete; });
  return { promise, resolve };
}
