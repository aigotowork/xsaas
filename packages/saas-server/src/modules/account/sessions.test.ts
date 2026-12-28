import { createSessionLifecycleRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";
/** @aiPurpose Verify native session listing projection and owner-scoped revocation. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { drizzle } from "drizzle-orm/d1";
import { eq, getTableName } from "drizzle-orm";
import { relations } from "@xsaas/app/db/schema.ts";
import { createSqliteD1 } from "@xsaas/app/tests/fixtures/sqlite-d1.ts";
import { createSessionLifecycle } from "@xsaas/saas-server/modules/identity/sessions/lifecycle.ts";
import { SQLiteDialect } from "drizzle-orm/sqlite-core";

import { authSessionTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";

const { getCurrentSessionMock, deleteSessionMock, selectMock, fromMock, whereMock, orderByMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(), deleteSessionMock: vi.fn(), selectMock: vi.fn(),
  fromMock: vi.fn(), whereMock: vi.fn(), orderByMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({ getDB: () => ({ select: selectMock }) }));
const { getDB } = await import("@xsaas/saas-cloudflare/database/index.ts");
const { createAccountSessionRepo } = await import("@xsaas/saas-server/modules/account/repository/profile/index.ts");
const { createAccountSessions } = await import("./sessions");
const nativeStore = createAccountSessionRepo({ db: getDB() });
const { getUserSessions, revokeUserSession } = createAccountSessions({
  access: { getCurrentSession: getCurrentSessionMock, requireVerifiedEmail: vi.fn() },
  repo: { listLive: nativeStore.listLive, delete: deleteSessionMock }, now: () => new Date(),
});

const USER_ID = "usr_test";
const CURRENT_SESSION_ID = "sess_current";
const OLDER_SESSION_ID = "sess_older";
const dialect = new SQLiteDialect();

function nativeSession({ id, createdAt }: { id: string; createdAt: Date }) {
  return {
    id, userId: USER_ID, createdAt, expiresAt: new Date(createdAt.getTime() + 60_000),
    userAgent: null, ipAddress: "203.0.113.1", selectedTeam: null,
  };
}

describe("native account sessions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentSessionMock.mockResolvedValue({
      kind: "cookie", id: CURRENT_SESSION_ID, userId: USER_ID,
      user: { id: USER_ID, email: "ada@example.com" }, teams: [],
    });
    selectMock.mockReturnValue({ from: fromMock });
    fromMock.mockReturnValue({ where: whereMock });
    whereMock.mockReturnValue({ orderBy: orderByMock });
    orderByMock.mockResolvedValue([
      nativeSession({ id: CURRENT_SESSION_ID, createdAt: new Date(2_000) }),
      nativeSession({ id: OLDER_SESSION_ID, createdAt: new Date(1_000) }),
    ]);
  });

  test("queries only the caller's unexpired native sessions, newest first", async () => {
    const before = Date.now();
    await getUserSessions();
    const after = Date.now();

    expect(fromMock).toHaveBeenCalledWith(authSessionTable);
    const filter = dialect.sqlToQuery(whereMock.mock.calls[0][0]);
    expect(filter.sql).toContain(`"${authSessionTable.userId.name}" = ?`);
    expect(filter.sql).toContain(`"${authSessionTable.expiresAt.name}" > ?`);
    expect(filter.params[0]).toBe(USER_ID);
    expect(filter.params[1]).toBeGreaterThanOrEqual(Math.floor(before / 1000));
    expect(filter.params[1]).toBeLessThanOrEqual(Math.floor(after / 1000));
    expect(dialect.sqlToQuery(orderByMock.mock.calls[0][0]).sql)
      .toBe(`"${getTableName(authSessionTable)}"."${authSessionTable.createdAt.name}" desc`);
  });

  test("projects native dates and metadata and marks the current session without exposing a token", async () => {
    const sessions = await getUserSessions();

    expect(sessions.map((session) => session.id)).toEqual([CURRENT_SESSION_ID, OLDER_SESSION_ID]);
    expect(sessions[0]).toMatchObject({
      userId: USER_ID, createdAt: 2_000, expiresAt: 62_000, expiration: new Date(62_000),
      ip: "203.0.113.1", isCurrentSession: true,
    });
    expect(sessions[1].isCurrentSession).toBe(false);
    expect(sessions[0].parsedUserAgent).toBeDefined();
    expect(selectMock.mock.calls[0][0]).not.toHaveProperty("token");
    expect(sessions[0]).not.toHaveProperty("token");
  });

  test("returns an empty list when no live native sessions remain", async () => {
    orderByMock.mockResolvedValue([]);

    await expect(getUserSessions()).resolves.toEqual([]);
  });

  test("scopes revocation to the caller even when the requested session id is foreign", async () => {
    await expect(revokeUserSession({ sessionId: "another-users-session" })).resolves.toEqual({ success: true });

    expect(deleteSessionMock).toHaveBeenCalledExactlyOnceWith({ sessionId: "another-users-session", userId: USER_ID });
  });

  test("refuses anonymous listing and revocation before storage access", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    await expect(getUserSessions()).rejects.toMatchObject({ code: "NOT_AUTHORIZED" });
    await expect(revokeUserSession({ sessionId: OLDER_SESSION_ID })).rejects.toMatchObject({ code: "NOT_AUTHORIZED" });

    expect(selectMock).not.toHaveBeenCalled();
    expect(deleteSessionMock).not.toHaveBeenCalled();
  });
});

describe("native session lifecycle persistence", () => {
  const NOW = new Date("2026-01-01T00:00:00Z");
  let fixture: ReturnType<typeof createSqliteD1>;
  const identity = { getUserFromDB: vi.fn(), getUserTeamsWithPermissions: vi.fn(async () => []) };
  const purgePrincipalCaches = vi.fn();

  beforeEach(() => {
    fixture = createSqliteD1({ tables: [authSessionTable] });
    purgePrincipalCaches.mockReset();
  });
  afterEach(() => fixture.sqlite.close());

  function persistence() {
    const db = drizzle(fixture.database.withSession("first-primary"), { relations });
    return { db, lifecycle: createSessionLifecycle({ repo: createSessionLifecycleRepo({ db }), identity, purgePrincipalCaches, now: () => NOW }) };
  }

  async function storedSession({ userId = USER_ID, expiresAt = new Date(NOW.getTime() + 60_000) }: { userId?: string; expiresAt?: Date } = {}) {
    const { db } = persistence();
    const [row] = await db.insert(authSessionTable).values({ userId, token: crypto.randomUUID(), expiresAt }).returning();
    return row;
  }

  test("foreign and expired sessions cannot change their selected workspace", async () => {
    const live = await storedSession();
    const expired = await storedSession({ expiresAt: NOW });
    const { db, lifecycle } = persistence();
    await expect(lifecycle.updateSessionSelectedTeam({ sessionId: live.id, userId: "other-user", selectedTeam: "foreign" })).resolves.toBeNull();
    await expect(lifecycle.updateSessionSelectedTeam({ sessionId: expired.id, userId: USER_ID, selectedTeam: "expired" })).resolves.toBeNull();
    await expect(lifecycle.updateSessionSelectedTeam({ sessionId: live.id, userId: USER_ID, selectedTeam: "current" })).resolves.toEqual({ selectedTeam: "current" });
    const [unchanged] = await db.select().from(authSessionTable).where(eq(authSessionTable.id, expired.id));
    expect(unchanged.selectedTeam).toBeNull();
  });

  test("single and user-wide deletion stay owner scoped", async () => {
    const own = await storedSession();
    const foreign = await storedSession({ userId: "other-user" });
    const { db, lifecycle } = persistence();
    await lifecycle.deleteSession({ sessionId: foreign.id, userId: USER_ID });
    expect(await db.select().from(authSessionTable)).toHaveLength(2);
    await lifecycle.deleteAllSessionsOfUser(USER_ID);
    expect(await db.select().from(authSessionTable)).toMatchObject([{ id: foreign.id }]);
    expect(await db.select().from(authSessionTable).where(eq(authSessionTable.id, own.id))).toEqual([]);
  });

  test("identity refresh invalidates bearer caches without rewriting native session facts", async () => {
    const row = await storedSession();
    const { db, lifecycle } = persistence();
    await lifecycle.updateAllSessionsOfUser(USER_ID);
    expect(purgePrincipalCaches).toHaveBeenCalledExactlyOnceWith(USER_ID);
    expect(await db.select().from(authSessionTable)).toEqual([row]);
    expect(identity.getUserTeamsWithPermissions).not.toHaveBeenCalled();
  });
});
