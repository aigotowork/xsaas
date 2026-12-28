/** @aiPurpose Verify staff identity projections and owner-scoped revocation against actual D1. */
import { and, eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { accountTable, authSessionTable, userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { analyticsContextTable, analyticsOutboxTable } from "@xsaas/saas-server/modules/analytics/storage/analytics-schema.ts";
import { emailMessageTable } from "@xsaas/saas-server/modules/email/storage/email-schema.ts";
import { ADMIN_IDENTITY_LIMITS } from "@xsaas/saas-server/modules/identity/policy/admin-identity.ts";
import { createNativeIdentityAdministration } from "@xsaas/saas-server/modules/account/administration/native-identity/service.ts";
import { createNativeIdentityRepo } from "@xsaas/saas-server/modules/identity/repository/observability/index.ts";

const NOW = new Date("2026-11-03T08:00:00.000Z");
let owner: typeof userTable.$inferSelect;
let foreign: typeof userTable.$inferSelect;

beforeEach(async () => {
  [owner, foreign] = await getDB().insert(userTable).values([
    { email: `${crypto.randomUUID()}@example.test`, emailVerified: true },
    { email: `${crypto.randomUUID()}@example.test`, emailVerified: true },
  ]).returning();
});

test("D1 pages include only unexpired sessions for the subject and never their bearer values", async () => {
  const db = getDB();
  const limit = ADMIN_IDENTITY_LIMITS.sessionsPerPage;
  // One statement per fixture row keeps D1's bound-parameter limit while retaining the full paging population.
  await db.batch([
    db.insert(authSessionTable).values(session({ userId: owner.id, expiresAt: NOW })),
    db.insert(authSessionTable).values(session({ userId: foreign.id })),
    ...Array.from({ length: limit + 1 }, (_, index) => db.insert(authSessionTable)
      .values(session({ userId: owner.id, createdAt: new Date(NOW.getTime() - index * 1000) }))),
  ]);
  const identity = capability();
  const first = await identity.listSessions({ userId: owner.id, page: 1 });
  const second = await identity.listSessions({ userId: owner.id, page: 2 });
  expect(first.items).toHaveLength(limit);
  expect(first.hasMore).toBe(true);
  expect(second.items).toHaveLength(1);
  expect(second.hasMore).toBe(false);
  expect(new Set([...first.items, ...second.items].map((item) => item.id)).size).toBe(limit + 1);
  expect(first.items[0].createdAt.getTime()).toBe(NOW.getTime());
  expect(first.items[0].userAgent?.length).toBe(ADMIN_IDENTITY_LIMITS.userAgentLength);
  expect(first.items[0].ipAddress?.length).toBe(ADMIN_IDENTITY_LIMITS.ipAddressLength);
  expect(first.items[0]).not.toHaveProperty("token");
  expect(first.items[0]).not.toHaveProperty("selectedTeam");
});

test("D1 revocation is owner scoped and immediately removes only the selected native bearer lookup", async () => {
  const db = getDB();
  const [selected, retained, other] = await db.insert(authSessionTable).values([
    session({ userId: owner.id }), session({ userId: owner.id }), session({ userId: foreign.id }),
  ]).returning();
  const identity = capability();
  expect(await identity.revokeSession({ userId: owner.id, sessionId: other.id })).toEqual({ revoked: false });
  expect(await identity.revokeSession({ userId: owner.id, sessionId: selected.id })).toEqual({ revoked: true });
  expect(await identity.revokeSession({ userId: owner.id, sessionId: selected.id })).toEqual({ revoked: false });
  expect(await db.select({ id: authSessionTable.id }).from(authSessionTable).where(eq(authSessionTable.token, selected.token))).toEqual([]);
  const rows = await db.select({ id: authSessionTable.id }).from(authSessionTable).where(and(eq(authSessionTable.userId, owner.id), eq(authSessionTable.token, retained.token)));
  expect(rows).toEqual([{ id: retained.id }]);
  expect(await db.select({ id: authSessionTable.id }).from(authSessionTable).where(eq(authSessionTable.id, other.id))).toEqual([{ id: other.id }]);
});

test("D1 incoming method query yields password presence without loading credential material", async () => {
  const db = getDB();
  await db.insert(accountTable).values([
    { userId: owner.id, providerId: "credential", accountId: owner.id, password: "private-hash" },
    { userId: owner.id, providerId: "github", accountId: "private-subject", accessToken: "private-access", refreshToken: "private-refresh", idToken: "private-id-token" },
    { userId: foreign.id, providerId: "google", accountId: foreign.id },
  ]);
  const rows = await createNativeIdentityRepo({ db }).readAccountMethods({ userId: owner.id });
  expect(rows).toHaveLength(2);
  expect(rows).toContainEqual({ providerId: "credential", passwordSet: true });
  expect(rows).toContainEqual({ providerId: "github", passwordSet: false });
  expect(JSON.stringify(rows)).not.toContain("private-");
});

test("diagnostics retain only linked nonrevoked authentication facts within the diagnostic window", async () => {
  const db = getDB();
  const [current, revoked, other] = await db.insert(analyticsContextTable).values([
    context({ userId: owner.id }), context({ userId: owner.id, revokedAt: NOW.getTime() - 1 }), context({ userId: foreign.id }),
  ]).returning();
  await db.insert(analyticsOutboxTable).values([
    event({ contextId: current.id }), event({ contextId: revoked.id }), event({ contextId: other.id }),
    event({ contextId: current.id, diagnosticUntil: NOW.getTime() }),
    { ...event({ contextId: current.id }), eventName: "workspace_created", event: { name: "workspace_created", params: { workspace_type: "shared" } } },
  ]);
  const rows = await createNativeIdentityRepo({ db }).readAuthenticationEvents({ userId: owner.id, now: NOW, limit: 20 });
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ name: "login", method: "password", occurredAt: NOW });
  expect(rows[0]).not.toHaveProperty("sourceKey");
  expect(rows[0]).not.toHaveProperty("contextId");
  expect(rows[0]).not.toHaveProperty("event");
});

test("email evidence matches current recipient and auth type, never message content or proof references", async () => {
  const db = getDB();
  const base = {
    mailboxKey: "platform", direction: "outbound" as const, purpose: "transactional" as const,
    recipientAddress: owner.email, bodyState: "ready" as const, contentExpiresAt: NOW,
    preparedKey: "private-proof-content", bodyKey: "private-proof-body", activeAttemptToken: "private-attempt",
    submission: "simulated" as const, delivery: "unobserved" as const, acceptedAt: NOW,
  };
  await db.insert(emailMessageTable).values([
    { ...base, activityType: "email-verification" }, { ...base, activityType: "password-reset" },
    { ...base, activityType: "email-verification", recipientAddress: foreign.email },
    { ...base, activityType: "ban-notice" },
  ]);
  const rows = await createNativeIdentityRepo({ db }).readAuthenticationEmails({ email: owner.email!, limit: 20 });
  expect(rows).toHaveLength(2);
  expect(rows.map((row) => row.type).sort()).toEqual(["email-verification", "password-reset"]);
  expect(rows[0]).toMatchObject({ submission: "simulated", delivery: "unobserved", acceptedAt: NOW });
  expect(JSON.stringify(rows)).not.toContain("private-");
  expect(rows[0]).not.toHaveProperty("recipientAddress");
});

function capability() {
  return createNativeIdentityAdministration({ repo: createNativeIdentityRepo({ db: getDB() }),
    requireLiveBrowserAdmin: async () => "authorized-test-staff", readProviders: async () => [], now: () => NOW });
}

function session({ userId, createdAt = NOW, expiresAt = new Date(NOW.getTime() + 60_000) }: {
  userId: string; createdAt?: Date; expiresAt?: Date;
}) {
  return { userId, token: crypto.randomUUID(), createdAt, updatedAt: createdAt, expiresAt,
    userAgent: "a".repeat(ADMIN_IDENTITY_LIMITS.userAgentLength + 1), ipAddress: "1".repeat(ADMIN_IDENTITY_LIMITS.ipAddressLength + 1) };
}

function context({ userId, revokedAt = null }: { userId: string; revokedAt?: number | null }) {
  return { userId, token: crypto.randomUUID(), consentRevision: "test", capturedAt: NOW.getTime(), expiresAt: NOW.getTime() + 60_000,
    revokedAt, purgeAt: NOW.getTime() + 60_000 };
}

function event({ contextId, diagnosticUntil = NOW.getTime() + 60_000 }: { contextId: string; diagnosticUntil?: number }) {
  return { sourceKey: crypto.randomUUID(), eventName: "login", event: { name: "login" as const, params: { method: "password" as const } },
    sourceSurface: "web" as const, contextId, occurredAt: NOW.getTime(), createdAt: NOW.getTime(), updatedAt: NOW.getTime(),
    mappingVersion: 1, state: "accepted" as const, attempts: 1, diagnosticUntil, purgeAt: NOW.getTime() + 60_000 };
}
