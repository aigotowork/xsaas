import { beforeEach, expect, test, vi } from "vitest";

import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { createActionOperationContext } from "@xsaas/app/server/action-context.ts";
import { exampleContract } from "@xsaas/app/contracts/library.ts";
import { readStoredLocale } from "@xsaas/app/server/request-locale.ts";
import type { OperationPolicy } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { CookieSession, CurrentSession, SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { __INTERNAL_TRUSTED_CLIENT_IP_HEADER } from "@xsaas/saas-server/runtime/utils/http/trusted-client-ip.ts";

vi.mock("server-only", () => ({}));
const request = vi.hoisted(() => ({ headers: vi.fn(), cookies: vi.fn(), set: vi.fn(), toString: vi.fn() }));
vi.mock("next/headers", () => ({ headers: request.headers, cookies: request.cookies }));
const identity = vi.hoisted(() => ({
  current: vi.fn<() => Promise<SessionValidationResult>>(),
  cookie: vi.fn<() => Promise<CookieSession>>(),
  verified: vi.fn<() => Promise<CurrentSession>>(),
  admin: vi.fn<() => Promise<string>>(),
}));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({
  getCurrentSession: identity.current, requireCookieSession: identity.cookie, requireVerifiedEmail: identity.verified,
}));
vi.mock("@xsaas/saas-server/composition/identity/admin-identity.ts", () => ({ requireApplicationLiveBrowserAdmin: identity.admin }));

beforeEach(() => {
  vi.resetAllMocks();
  identity.current.mockResolvedValue(null);
  identity.cookie.mockRejectedValue(new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" }));
  identity.admin.mockRejectedValue(new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" }));
  request.headers.mockResolvedValue(new Headers({
    [__INTERNAL_TRUSTED_CLIENT_IP_HEADER]: "192.0.2.10",
    "x-forwarded-for": "203.0.113.99",
    cookie: "session=inbound",
  }));
  request.cookies.mockResolvedValue({ toString: request.toString, set: request.set });
  request.toString.mockReturnValue("session=current");
});

test("the selected anonymous Action retains real trusted request facts and current mutable cookies", async () => {
  const operation = await createActionOperationContext(exampleContract.listExampleArticles["~orpc"].meta);
  await expect(operation.authorize()).resolves.toBeNull();
  await expect(operation.getClientIp?.()).resolves.toBe("192.0.2.10");
  await expect(operation.getLocale()).resolves.toBe(DEFAULT_LOCALE);
  expect((await operation.getRequestHeaders?.())?.get("cookie")).toBe("session=current");

  request.toString.mockReturnValue("session=updated");
  expect((await operation.getRequestHeaders?.())?.get("cookie")).toBe("session=updated");
  await operation.applyResponseHeaders?.(new Headers({ "set-cookie": "locale=en; Path=/; Secure; SameSite=Lax" }));
  expect(request.set).toHaveBeenCalledWith("locale", "en", expect.objectContaining({ path: "/", secure: true, sameSite: "lax" }));
  await expect(readStoredLocale()).resolves.toBeNull();
});

test("untrusted forwarding headers cannot supply an Action client IP", async () => {
  request.headers.mockResolvedValue(new Headers({ "x-forwarded-for": "203.0.113.99" }));
  const operation = await createActionOperationContext(exampleContract.listExampleArticles["~orpc"].meta);
  await expect(operation.getClientIp?.()).resolves.toBeNull();
});

test.each<{ policy: OperationPolicy; code: string }>([
  { policy: { auth: "session", serverAction: "example" }, code: "NOT_AUTHORIZED" },
  { policy: { auth: "verified", serverAction: "example" }, code: "NOT_AUTHORIZED" },
  { policy: { auth: "admin", serverAction: "example" }, code: "FORBIDDEN" },
  { policy: { auth: "bearer", scope: null, audience: "any", sessionAuth: "required", serverAction: "example" }, code: "NOT_AUTHORIZED" },
])("selected $policy.auth admission retains the native anonymous refusal", async ({ policy, code }) => {
  const operation = await createActionOperationContext(policy);
  await expect(operation.authorize()).rejects.toMatchObject({ code });
});

test("selected private Actions use native cookie/verified/live-admin guards and reread identity after admission", async () => {
  const session: CookieSession = {
    kind: "cookie", id: "session", userId: "member", createdAt: 0, expiresAt: 60_000, teams: [],
    user: { id: "member", email: "member@example.test", firstName: null, lastName: null, avatar: null,
      role: "user", emailVerified: true, emailVerifiedAt: null, preferredLocale: DEFAULT_LOCALE,
      createdAt: new Date(0), updatedAt: new Date(0), bannedAt: null },
  };
  identity.cookie.mockResolvedValue(session);
  identity.verified.mockResolvedValue(session);
  identity.current.mockResolvedValue(session);
  identity.admin.mockResolvedValue("staff");
  for (const auth of ["session", "verified", "admin"] as const) {
    const operation = await createActionOperationContext({ auth, serverAction: "example" });
    await expect(operation.authorize()).resolves.toBeNull();
  }
  expect(identity.cookie).toHaveBeenCalledTimes(2);
  expect(identity.verified).toHaveBeenCalledTimes(1);
  expect(identity.admin).toHaveBeenCalledTimes(1);
  const operation = await createActionOperationContext({ auth: "session", serverAction: "example" });
  await operation.authorize();
  await expect(operation.getCookieSession?.()).resolves.toBe(session);
  await expect(operation.getOptionalUserId?.()).resolves.toBe(session.userId);
  await expect(readStoredLocale()).resolves.toBe(DEFAULT_LOCALE);
  identity.current.mockResolvedValue(null);
  await expect(operation.getCookieSession?.()).resolves.toBeNull();
  await expect(operation.getOptionalUserId?.()).resolves.toBeUndefined();
  await expect(readStoredLocale()).resolves.toBeNull();
  await expect(operation.authorize()).resolves.toBeNull();
  expect(identity.cookie).toHaveBeenCalledTimes(3);
});

test("an unselected CMS capability fails before anonymous admission", async () => {
  const operation = await createActionOperationContext({ auth: "none", capability: "cms", serverAction: "example" });
  await expect(operation.authorize()).rejects.toThrow("Operation capability admission is not configured.");
});
