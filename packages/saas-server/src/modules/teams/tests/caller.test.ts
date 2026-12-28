/** @aiPurpose Keep selectable workspace reads equivalent to full Team authority, including guests and revocation. */
import { expect, test, vi } from "vitest";
import { createTeamCallerReader } from "../caller";
import { createTeamService } from "../service";
import { SYSTEM_ROLES_ENUM } from "../policy/team-roles";
import type { ListedMembership } from "../repository/index";
import { fixture, NOW, workspace } from "./fixture";

vi.mock("server-only", () => ({}));

test("full and selectable readers retain guests, permanent personal owners and team-scoped role names", async () => {
  const memberships = [
    member({ teamId: "guest", roleId: SYSTEM_ROLES_ENUM.GUEST }),
    member({ teamId: "personal", personalOwnerId: "u1" }),
    member({ teamId: "custom", roleId: "custom-role", isSystemRole: 0 }),
    member({ teamId: "wrong-role-team", roleId: "custom-role", isSystemRole: 0 }),
  ];
  const deps = fixture({ listUserMemberships: vi.fn(async () => memberships),
    findRolesByIds: vi.fn(async () => [{ id: "custom-role", teamId: "custom", name: "Reader", permissions: [] }]) });
  const narrow = createTeamCallerReader(deps);
  const actual = await narrow.getUserTeams();
  expect(actual).toEqual(await createTeamService(deps).getUserTeams());
  expect(actual.map(({ id, role }) => ({ id, role: role.name }))).toEqual([
    { id: "guest", role: SYSTEM_ROLES_ENUM.GUEST }, { id: "personal", role: SYSTEM_ROLES_ENUM.OWNER },
    { id: "custom", role: "Reader" }, { id: "wrong-role-team", role: "" },
  ]);
  expect((await narrow.getTeamForCaller("guest")).id).toBe("guest");
  expect(deps.access.requireTeamPermission).not.toHaveBeenCalled();
});

test("audience, expiry, inactive membership and invalid personal ownership all refuse visibility", async () => {
  const memberships = [member({ teamId: "hidden" }), member({ teamId: "expired", expiresAt: NOW }),
    member({ teamId: "inactive", isActive: 0 }), member({ teamId: "foreign-personal", personalOwnerId: "another-user" }),
    member({ teamId: "expiring-personal", personalOwnerId: "u1", expiresAt: new Date(NOW.getTime() + 1) })];
  const deps = fixture({ listUserMemberships: vi.fn(async () => memberships) });
  deps.access.isTeamInAudience = (teamId) => teamId !== "hidden";
  const reader = createTeamCallerReader(deps);
  expect(await reader.getUserTeams()).toEqual([]);
  for (const membership of memberships) {
    await expect(reader.getTeamForCaller(membership.teamId)).rejects.toMatchObject({ code: "NOT_FOUND" });
  }
});

test("a reader retains no membership cache across live revocation and refuses before data on identity failure", async () => {
  let memberships = [member({ teamId: "live" })];
  const deps = fixture({ listUserMemberships: vi.fn(async () => memberships) });
  const reader = createTeamCallerReader(deps);
  expect((await reader.getTeamForCaller("live")).id).toBe("live");
  memberships = [];
  await expect(reader.getTeamForCaller("live")).rejects.toMatchObject({ code: "NOT_FOUND" });
  vi.mocked(deps.repo.listUserMemberships).mockClear();
  vi.mocked(deps.access.requireVerifiedEmail).mockRejectedValueOnce(new Error("identity_refused"));
  await expect(reader.getUserTeams()).rejects.toThrow("identity_refused");
  expect(deps.repo.listUserMemberships).not.toHaveBeenCalled();
});

function member({ teamId, personalOwnerId = null, roleId = SYSTEM_ROLES_ENUM.OWNER, isSystemRole = 1, isActive = 1, expiresAt = null }: {
  teamId: string; personalOwnerId?: string | null; roleId?: string; isSystemRole?: number; isActive?: number; expiresAt?: Date | null;
}): ListedMembership {
  return { id: `member-${teamId}`, teamId, userId: "u1", roleId, isSystemRole, isActive, expiresAt,
    team: workspace({ id: teamId, personalOwnerId }) };
}
