import { createSessionIdentityRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";
import { beforeEach, describe, expect, test, vi } from "vitest";

const { getDBMock, findMembershipsMock, findRolesMock, ensurePersonalWorkspaceMock } = vi.hoisted(() => ({
  getDBMock: vi.fn(),
  findMembershipsMock: vi.fn(),
  findRolesMock: vi.fn(),
  ensurePersonalWorkspaceMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({
  getDB: getDBMock,
}));


const { createSessionIdentityReader, requireNormalizedSessionEmail } = await import("@xsaas/saas-vinext/utils/session-user.ts");
const { getDB } = await import("@xsaas/saas-cloudflare/database/index.ts");

describe("requireNormalizedSessionEmail", () => {
  test("returns the trimmed, lowercased email", () => {
    const session = { user: { email: "  Bob@Example.COM " } };
    expect(requireNormalizedSessionEmail(session)).toBe("bob@example.com");
  });

  test("throws when the session has no email", () => {
    const session = { user: { email: null } };
    expect(() => requireNormalizedSessionEmail(session)).toThrow();
  });

  test("throws when the email is an empty string", () => {
    const session = { user: { email: "" } };
    expect(() => requireNormalizedSessionEmail(session)).toThrow();
  });
});

describe("getUserTeamsWithPermissions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getDBMock.mockReturnValue({
      query: {
        teamMembershipTable: { findMany: findMembershipsMock },
        teamRoleTable: { findMany: findRolesMock },
      },
    });
  });

  test("loads repeated custom roles in one batched query", async () => {
    findMembershipsMock.mockResolvedValue([
      createMembership({ teamId: "team-1", roleId: "role-1" }),
      createMembership({ teamId: "team-2", roleId: "role-1" }),
    ]);
    findRolesMock.mockResolvedValue([{
      id: "role-1",
      teamId: "team-1",
      name: "Editor",
      permissions: [
        "access_dashboard",
        "create_components",
        "edit_components",
        "delete_components",
      ],
    }]);

    const teams = await createSessionIdentityReader({ repo: createSessionIdentityRepo({ db: getDB() }), workspaces: { ensurePersonalWorkspace: ensurePersonalWorkspaceMock } }).getUserTeamsWithPermissions("user-1");

    expect(findRolesMock).toHaveBeenCalledOnce();
    expect(findRolesMock).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ["role-1"] } },
    }));
    // The role row belongs to team-1 only; the team-2 membership referencing it must
    // resolve to no permissions (a role from another team never grants access).
    expect(teams.map((team) => team.role.name)).toEqual(["Editor", ""]);
    expect(teams.map((team) => team.permissions)).toEqual([
      ["access_dashboard"],
      [],
    ]);
  });

  test("skips the custom-role query for system-only memberships", async () => {
    findMembershipsMock.mockResolvedValue([
      createMembership({ teamId: "team-1", roleId: "member", isSystemRole: 1 }),
    ]);

    const teams = await createSessionIdentityReader({ repo: createSessionIdentityRepo({ db: getDB() }), workspaces: { ensurePersonalWorkspace: ensurePersonalWorkspaceMock } }).getUserTeamsWithPermissions("user-1");

    expect(findRolesMock).not.toHaveBeenCalled();
    expect(teams[0]?.role).toMatchObject({
      id: "member",
      name: "member",
      isSystemRole: true,
    });
    expect(teams[0]?.permissions).toEqual(["access_dashboard"]);
  });

  test("drops inactive and expired memberships during hydration", async () => {
    findMembershipsMock.mockResolvedValue([
      createMembership({ teamId: "team-1", roleId: "member", isSystemRole: 1 }),
      createMembership({ teamId: "team-2", roleId: "member", isSystemRole: 1, isActive: 0 }),
      createMembership({
        teamId: "team-3",
        roleId: "member",
        isSystemRole: 1,
        expiresAt: new Date(Date.now() - 1000),
      }),
    ]);

    const teams = await createSessionIdentityReader({ repo: createSessionIdentityRepo({ db: getDB() }), workspaces: { ensurePersonalWorkspace: ensurePersonalWorkspaceMock } }).getUserTeamsWithPermissions("user-1");

    expect(teams.map((team) => team.id)).toEqual(["team-1"]);
  });

  test("provisions before membership reads and narrows personal owner permissions", async () => {
    findMembershipsMock.mockImplementation(async () => {
      expect(ensurePersonalWorkspaceMock).toHaveBeenCalledExactlyOnceWith({ userId: "user-1" });
      return [createMembership({ teamId: "personal", roleId: "owner", isSystemRole: 1, personalOwnerId: "user-1" })];
    });

    const teams = await createSessionIdentityReader({ repo: createSessionIdentityRepo({ db: getDB() }), workspaces: { ensurePersonalWorkspace: ensurePersonalWorkspaceMock } }).getUserTeamsWithPermissions("user-1");

    expect(teams[0]).toMatchObject({ kind: "personal" });
    expect(teams[0]?.permissions).toEqual(expect.arrayContaining(["access_dashboard", "access_billing", "manage_api_keys"]));
    expect(teams[0]?.permissions).not.toContain("invite_members");
    expect(teams[0]?.permissions).not.toContain("delete_team");
  });

  test("requires permanent personal membership while retaining unexpired shared memberships", async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    findMembershipsMock.mockResolvedValue([
      createMembership({ teamId: "permanent-personal", roleId: "owner", isSystemRole: 1, personalOwnerId: "user-1" }),
      createMembership({ teamId: "expiring-personal", roleId: "owner", isSystemRole: 1, personalOwnerId: "user-1", expiresAt }),
      createMembership({ teamId: "expiring-shared", roleId: "member", isSystemRole: 1, expiresAt }),
    ]);

    const teams = await createSessionIdentityReader({ repo: createSessionIdentityRepo({ db: getDB() }), workspaces: { ensurePersonalWorkspace: ensurePersonalWorkspaceMock } }).getUserTeamsWithPermissions("user-1");

    expect(teams.map((team) => team.id)).toEqual(["permanent-personal", "expiring-shared"]);
  });

  test("omits foreign and non-owner memberships in personal workspaces", async () => {
    findMembershipsMock.mockResolvedValue([
      createMembership({ teamId: "foreign", roleId: "owner", isSystemRole: 1, personalOwnerId: "user-2" }),
      createMembership({ teamId: "wrong-role", roleId: "member", isSystemRole: 1, personalOwnerId: "user-1" }),
      createMembership({ teamId: "shared", roleId: "member", isSystemRole: 1 }),
    ]);

    await expect(createSessionIdentityReader({ repo: createSessionIdentityRepo({ db: getDB() }), workspaces: { ensurePersonalWorkspace: ensurePersonalWorkspaceMock } }).getUserTeamsWithPermissions("user-1")).resolves.toMatchObject([{ id: "shared", kind: "shared" }]);
  });
});

function createMembership({
  teamId,
  roleId,
  isSystemRole = 0,
  isActive = 1,
  expiresAt = null,
  personalOwnerId = null,
}: {
  teamId: string;
  roleId: string;
  isSystemRole?: number;
  isActive?: number;
  expiresAt?: Date | null;
  personalOwnerId?: string | null;
}) {
  return {
    teamId,
    roleId,
    isSystemRole,
    isActive,
    expiresAt,
    team: {
      personalOwnerId,
      name: `Team ${teamId}`,
      slug: teamId,
      subscriptionPlanId: "free",
      subscriptionStatus: null,
    },
  };
}
