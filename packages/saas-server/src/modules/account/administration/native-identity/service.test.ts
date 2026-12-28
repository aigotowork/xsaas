/** @aiPurpose Verify guarded native administration, bounded reads and truthful mutation outcomes. */
import { beforeEach, expect, test, vi } from "vitest";
import { ADMIN_IDENTITY_LIMITS } from "@xsaas/saas-server/modules/identity/policy/admin-identity.ts";
import { adminUserSessionsSchema, revokeAdminUserSessionSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-identity.schema.ts";
import { adminIdentityContract } from "@xsaas/saas-server/contracts/browser/admin-identity.ts";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { createNativeIdentityAdministration } from "./service";
import type { AdminBrowserSession } from "./contracts";
import type { NativeIdentityRepo } from "@xsaas/saas-server/modules/identity/repository/observability/index.ts";

vi.mock("server-only", () => ({}));
const NOW = new Date("2026-11-03T08:00:00.000Z");
const repo = {
  readAccountMethods: vi.fn<NativeIdentityRepo["readAccountMethods"]>(),
  listSessions: vi.fn<NativeIdentityRepo["listSessions"]>(),
  deleteSession: vi.fn<NativeIdentityRepo["deleteSession"]>(),
  readAuthenticationEvents: vi.fn<NativeIdentityRepo["readAuthenticationEvents"]>(),
  readAuthenticationEmails: vi.fn<NativeIdentityRepo["readAuthenticationEmails"]>(),
};
const guard = vi.fn<() => Promise<string>>();
const providers = vi.fn();
const administration = createNativeIdentityAdministration({ repo, requireLiveBrowserAdmin: guard, readProviders: providers, now: () => NOW });

beforeEach(() => {
  vi.resetAllMocks();
  guard.mockResolvedValue("staff");
  providers.mockResolvedValue([]);
  repo.readAccountMethods.mockResolvedValue([]);
  repo.listSessions.mockResolvedValue([]);
  repo.deleteSession.mockResolvedValue(false);
  repo.readAuthenticationEvents.mockResolvedValue([]);
  repo.readAuthenticationEmails.mockResolvedValue([]);
});

test("every entry checks live browser administration before reading evidence or mutating", async () => {
  guard.mockRejectedValue(new Error("live browser administration required"));
  const calls = [
    () => administration.getAuthenticationMethods({ userId: "owner", passkeyCount: 0 }),
    () => administration.listSessions({ userId: "owner", page: 1 }),
    () => administration.revokeSession({ userId: "owner", sessionId: "session-row" }),
    () => administration.getDiagnostics({ userId: "owner", email: "owner@example.test" }),
  ];
  for (const call of calls) {
    await expect(call()).rejects.toThrow("live browser administration required");
  }
  expect(guard).toHaveBeenCalledTimes(calls.length);
  for (const method of Object.values(repo)) {
    expect(method).not.toHaveBeenCalled();
  }
  expect(providers).not.toHaveBeenCalled();
});

test("session pages use one clock snapshot, stable bounded offset and a lookahead row", async () => {
  const limit = ADMIN_IDENTITY_LIMITS.sessionsPerPage;
  const rows: AdminBrowserSession[] = Array.from({ length: limit + 1 }, (_, index) => ({
    id: `row-${index}`, createdAt: NOW, updatedAt: NOW, expiresAt: new Date(NOW.getTime() + 60_000), ipAddress: null, userAgent: null,
  }));
  repo.listSessions.mockResolvedValue(rows);
  const page = await administration.listSessions({ userId: "owner", page: 2 });
  expect(repo.listSessions).toHaveBeenCalledExactlyOnceWith({ userId: "owner", now: NOW, offset: limit, limit: limit + 1 });
  expect(page).toMatchObject({ page: 2, capturedAt: NOW, hasMore: true });
  expect(page.items).toEqual(rows.slice(0, limit));
  repo.listSessions.mockResolvedValue([]);
  expect(await administration.listSessions({ userId: "owner", page: 1 })).toMatchObject({ items: [], hasMore: false });
});

test("repeat revocation reports absence and storage failure never becomes success", async () => {
  const command = { userId: "owner", sessionId: "session-row" };
  repo.deleteSession.mockResolvedValueOnce(true);
  expect(await administration.revokeSession(command)).toEqual({ revoked: true });
  expect(await administration.revokeSession(command)).toEqual({ revoked: false });
  expect(repo.deleteSession).toHaveBeenLastCalledWith(command);
  repo.deleteSession.mockRejectedValue(new Error("D1 unavailable"));
  await expect(administration.revokeSession(command)).rejects.toThrow("D1 unavailable");
});

test("diagnostics cap each independent source and omit email reads when no current address exists", async () => {
  const limit = ADMIN_IDENTITY_LIMITS.diagnosticItems;
  repo.readAuthenticationEvents.mockResolvedValue(Array.from({ length: limit + 1 }, (_, index) => ({ id: String(index), name: "login", method: "password", occurredAt: NOW })));
  const diagnostics = await administration.getDiagnostics({ userId: "owner", email: null });
  expect(diagnostics.events).toHaveLength(limit);
  expect(diagnostics).toMatchObject({ eventsTruncated: true, emails: [], emailsTruncated: false, capturedAt: NOW });
  expect(repo.readAuthenticationEmails).not.toHaveBeenCalled();
  expect(repo.readAuthenticationEvents).toHaveBeenCalledExactlyOnceWith({ userId: "owner", now: NOW, limit: limit + 1 });
  repo.readAuthenticationEmails.mockRejectedValue(new Error("email repo unavailable"));
  await expect(administration.getDiagnostics({ userId: "owner", email: "owner@example.test" })).rejects.toThrow("email repo unavailable");
});

test("session schemas reject unbounded identifiers, fractional pages and excessive offsets", () => {
  expect(adminUserSessionsSchema.parse({ userId: "owner" }).page).toBe(1);
  for (const page of [0, 1.5, ADMIN_IDENTITY_LIMITS.maxSessionPage + 1]) {
    expect(adminUserSessionsSchema.safeParse({ userId: "owner", page }).success).toBe(false);
  }
  expect(adminUserSessionsSchema.safeParse({ userId: "x".repeat(ID_MAX_LENGTH + 1), page: 1 }).success).toBe(false);
  expect(revokeAdminUserSessionSchema.safeParse({ userId: "owner", sessionId: "x".repeat(ID_MAX_LENGTH + 1) }).success).toBe(false);
});

test("both native browser contracts require admin admission and remain privately grouped", () => {
  for (const operation of Object.values(adminIdentityContract)) {
    expect(operation["~orpc"].meta).toMatchObject({ auth: "admin", serverAction: "admin-identity" });
    expect(operation["~orpc"].route.path).toBeUndefined();
  }
});
