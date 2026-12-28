/** @aiPurpose Pin native user projections, listing consistency and durable role cleanup. */
// The role row is already durable when the demotion cleanup runs, so a cleanup failure must never
// skip principal invalidation. Browser sessions read the native current user on the next request.
// Listing count and page filters must also agree.

import { beforeEach, expect, test, vi } from "vitest";

const {
  dbMock,
  likeCalls,
  revokeInternalApiKeysForUserMock,
  revokeInternalOAuthGrantsForUserMock,
  updateAllSessionsOfUserMock,
} = vi.hoisted(() => ({
  dbMock: {
    select: vi.fn(),
    update: vi.fn(),
    query: { userTable: { findMany: vi.fn(), findFirst: vi.fn() },
      passKeyCredentialTable: { findMany: vi.fn() } },
  },
  likeCalls: [] as string[],
  revokeInternalApiKeysForUserMock: vi.fn(),
  revokeInternalOAuthGrantsForUserMock: vi.fn(),
  updateAllSessionsOfUserMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));

// The count filter is built with a drizzle operator now, so the pattern it receives is only visible
// through the operator itself; the relational filter is read straight off the findMany argument.
vi.mock("drizzle-orm", async (importOriginal) => ({
  ...(await importOriginal<typeof import("drizzle-orm")>()),
  like: (_column: unknown, pattern: string) => {
    likeCalls.push(pattern);
    return { pattern };
  },
}));

const { ROLES_ENUM } = await import("@xsaas/saas-server/modules/identity/policy/roles.ts");
const { createUserAdministration } = await import("../users");
const { createUserAdministrationRepo } = await import("@xsaas/saas-server/modules/account/repository/users/index.ts");
const { listAdminUsers, setUserRole, getAdminUserDetail, getAdminUserSummary } = createUserAdministration({
  repo: createUserAdministrationRepo({ db: dbMock as unknown as ReturnType<typeof import("@xsaas/saas-cloudflare/database/index.ts")["getDB"]> }),
  effects: { revokeInternalApiKeysForUser: revokeInternalApiKeysForUserMock,
    revokeInternalOAuthGrantsForUser: revokeInternalOAuthGrantsForUserMock,
    refreshSessions: updateAllSessionsOfUserMock },
});

const USER_ID = "usr_1";

function summaryRow(role: string, bannedAt: Date | null = null) {
  return {
    id: USER_ID,
    email: "user@example.com",
    firstName: null,
    lastName: null,
    role,
    emailVerified: true,
    emailVerifiedAt: new Date(),
    name: "Fixture User",
    createdAt: new Date(),
    lastActiveAt: null,
    bannedAt,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  likeCalls.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => undefined);

  dbMock.select.mockImplementation(() => ({
    from: () => ({ where: async () => [{ count: 0 }] }),
  }));
  dbMock.update.mockImplementation(() => ({
    set: () => ({ where: () => ({ returning: async () => [{ id: USER_ID }] }) }),
  }));
  dbMock.query.userTable.findMany.mockResolvedValue([]);
  dbMock.query.passKeyCredentialTable.findMany.mockResolvedValue([]);
  dbMock.query.userTable.findFirst.mockResolvedValue(summaryRow(ROLES_ENUM.USER));
  revokeInternalApiKeysForUserMock.mockResolvedValue(0);
  revokeInternalOAuthGrantsForUserMock.mockResolvedValue(0);
  updateAllSessionsOfUserMock.mockResolvedValue(undefined);
});

test("demotion revokes both credential kinds and then refreshes sessions", async () => {
  await setUserRole({ userId: USER_ID, role: ROLES_ENUM.USER });

  expect(revokeInternalApiKeysForUserMock).toHaveBeenCalledWith({ userId: USER_ID });
  expect(revokeInternalOAuthGrantsForUserMock).toHaveBeenCalledWith({ userId: USER_ID });
  expect(updateAllSessionsOfUserMock).toHaveBeenCalledWith({ userId: USER_ID });
});

test("a failed key revocation still refreshes sessions and still revokes the grants", async () => {
  revokeInternalApiKeysForUserMock.mockRejectedValue(new Error("D1 unavailable"));

  await expect(setUserRole({ userId: USER_ID, role: ROLES_ENUM.USER })).resolves.toMatchObject({
    id: USER_ID,
  });

  expect(revokeInternalOAuthGrantsForUserMock).toHaveBeenCalledWith({ userId: USER_ID });
  expect(updateAllSessionsOfUserMock).toHaveBeenCalledWith({ userId: USER_ID });
});

test("a failed grant revocation still refreshes sessions and still revokes the keys", async () => {
  revokeInternalOAuthGrantsForUserMock.mockRejectedValue(new Error("KV unavailable"));

  await setUserRole({ userId: USER_ID, role: ROLES_ENUM.USER });

  expect(revokeInternalApiKeysForUserMock).toHaveBeenCalledWith({ userId: USER_ID });
  expect(updateAllSessionsOfUserMock).toHaveBeenCalledWith({ userId: USER_ID });
});

test("promotion revokes nothing but still refreshes sessions", async () => {
  dbMock.query.userTable.findFirst.mockResolvedValue(summaryRow(ROLES_ENUM.ADMIN));

  await setUserRole({ userId: USER_ID, role: ROLES_ENUM.ADMIN });

  expect(revokeInternalApiKeysForUserMock).not.toHaveBeenCalled();
  expect(revokeInternalOAuthGrantsForUserMock).not.toHaveBeenCalled();
  expect(updateAllSessionsOfUserMock).toHaveBeenCalledWith({ userId: USER_ID });
});

// The other half of "a banned account is never an admin": `banUser` refuses to ban an admin, so
// promotion has to refuse a banned account, or ban → promote → unban leaves one.
test("a banned user cannot be promoted, and the role row is never written", async () => {
  dbMock.query.userTable.findFirst.mockResolvedValue(summaryRow(ROLES_ENUM.USER, new Date()));

  await expect(setUserRole({ userId: USER_ID, role: ROLES_ENUM.ADMIN })).rejects.toMatchObject({
    code: "PRECONDITION_FAILED",
  });

  expect(dbMock.update).not.toHaveBeenCalled();
  expect(updateAllSessionsOfUserMock).not.toHaveBeenCalled();
});

test("a missing user is still NOT_FOUND on promotion", async () => {
  dbMock.query.userTable.findFirst.mockResolvedValue(undefined);

  await expect(setUserRole({ userId: USER_ID, role: ROLES_ENUM.ADMIN })).rejects.toMatchObject({
    code: "NOT_FOUND",
  });

  expect(dbMock.update).not.toHaveBeenCalled();
});

// Demotion only ever moves toward the invariant, so a ban must never block it.
test("a banned user can still be demoted to user", async () => {
  dbMock.query.userTable.findFirst.mockResolvedValue(summaryRow(ROLES_ENUM.USER, new Date()));

  await expect(setUserRole({ userId: USER_ID, role: ROLES_ENUM.USER })).resolves.toMatchObject({
    id: USER_ID,
    role: ROLES_ENUM.USER,
  });

  expect(revokeInternalApiKeysForUserMock).toHaveBeenCalledWith({ userId: USER_ID });
  expect(updateAllSessionsOfUserMock).toHaveBeenCalledWith({ userId: USER_ID });
});

test("the count and the page filter on one email pattern", async () => {
  await listAdminUsers({ page: 1, pageSize: 10, emailFilter: "needle" });

  const listWhere = dbMock.query.userTable.findMany.mock.calls[0]?.[0]?.where;

  expect(likeCalls).toEqual(["%needle%"]);
  expect(listWhere).toEqual({ email: { like: likeCalls[0] } });
});

test("an absent email filter narrows neither the count nor the page", async () => {
  await listAdminUsers({ page: 1, pageSize: 10 });

  expect(likeCalls).toEqual([]);
  expect(dbMock.query.userTable.findMany.mock.calls[0]?.[0]?.where).toBeUndefined();
});

test("native detail retains verification and safe Passkey facts without a second account-repo read", async () => {
  const verifiedAt = new Date("2026-01-01T00:00:00.000Z");
  dbMock.query.userTable.findFirst.mockResolvedValue({ ...summaryRow(ROLES_ENUM.USER), emailVerifiedAt: verifiedAt });
  const passkeys = [{ id: "pkey_fixture", name: "Work key", deviceType: "singleDevice", backedUp: false,
    aaguid: null, counter: 2, createdAt: verifiedAt }];
  dbMock.query.passKeyCredentialTable.findMany.mockResolvedValue(passkeys);
  const detail = await getAdminUserDetail({ userId: USER_ID });
  expect(detail).toMatchObject({ emailVerifiedAt: verifiedAt, passkeys });
  expect(detail).not.toHaveProperty("hasPassword");
  expect(detail).not.toHaveProperty("googleAccountId");
  expect(dbMock.query.passKeyCredentialTable.findMany).toHaveBeenCalledExactlyOnceWith({
    where: { userId: USER_ID }, orderBy: { createdAt: "desc" },
    columns: { id: true, aaguid: true, counter: true, name: true, deviceType: true, backedUp: true, createdAt: true },
  });
});

test("native summary uses canonical name and reports unverified separately from suspension", async () => {
  const bannedAt = new Date();
  dbMock.query.userTable.findFirst.mockResolvedValue({ ...summaryRow(ROLES_ENUM.USER, bannedAt), name: "Display Name", emailVerified: false });
  expect(await getAdminUserSummary({ userId: USER_ID })).toMatchObject({ name: "Display Name", status: "inactive", bannedAt });
});
