import { expect, test, vi } from "vitest";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { readWithinAdminLifetime } from "./read-lifetime";

test.each(["session", "permission", "signout"])("a %s boundary change aborts a real read and rejects a late result without replay", async (change) => {
  const session: CookieSession = {
    kind: "cookie", id: "admin-session", userId: "admin", createdAt: 0, expiresAt: 60_000, teams: [],
    user: { id: "admin", email: "admin@example.test", role: "admin", firstName: null, lastName: null, avatar: null,
      emailVerified: true, emailVerifiedAt: null, preferredLocale: null, createdAt: new Date(0), updatedAt: new Date(0), bannedAt: null },
  };
  useSessionStore.getState().setSession(session);
  const pending = Promise.withResolvers<string>();
  let received: AbortSignal | undefined;
  const read = vi.fn((signal: AbortSignal) => {
    received = signal;
    return pending.promise;
  });
  const completion = readWithinAdminLifetime({ signal: new AbortController().signal, read });
  if (change === "signout") {
    useSessionStore.getState().clearSession({ reason: "sign-out" });
  } else {
    useSessionStore.getState().setSession(change === "session" ? { ...session, id: "another-session" } : { ...session, user: { ...session.user, role: "user" } });
  }
  expect(received?.aborted).toBe(true);
  pending.resolve("obsolete");
  await expect(completion).rejects.toMatchObject({ name: "AbortError" });
  expect(read).toHaveBeenCalledTimes(1);
});

test("an ordinary anonymous refresh preserves an in-flight query and explicit navigation abort retains its reason", async () => {
  useSessionStore.getState().setSession(null);
  const controller = new AbortController();
  const pending = Promise.withResolvers<string>();
  const completion = readWithinAdminLifetime({ signal: controller.signal, read: () => pending.promise });
  useSessionStore.getState().setSession(null);
  pending.resolve("current");
  await expect(completion).resolves.toBe("current");
  const reason = { navigation: "superseded" };
  controller.abort(reason);
  const read = vi.fn();
  await expect(readWithinAdminLifetime({ signal: controller.signal, read })).rejects.toBe(reason);
  expect(read).not.toHaveBeenCalled();
});
