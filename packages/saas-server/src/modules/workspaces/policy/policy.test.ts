import { describe, expect, it } from "vitest";

import { SYSTEM_ROLE_PERMISSIONS, SYSTEM_ROLES_ENUM, TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getWorkspaceKind, getWorkspacePermissions, isSharedWorkspaceCreationEnabled, isWorkspaceAddonAvailable, selectWorkspace } from "./policy";

describe("workspace access and product modes", () => {
  const ownerPermissions = SYSTEM_ROLE_PERMISSIONS[SYSTEM_ROLES_ENUM.OWNER];
  const owner = {
    personalOwnerId: "owner",
    userId: "owner",
    roleId: SYSTEM_ROLES_ENUM.OWNER,
    isSystemRole: true,
    permissions: ownerPermissions,
  };

  it("derives personal identity only from the durable owner relation", () => {
    expect(getWorkspaceKind({ personalOwnerId: null })).toBe("shared");
    expect(getWorkspaceKind({ personalOwnerId: "owner" })).toBe("personal");
  });

  it("keeps personal billing and API access while excluding collaboration and deletion", () => {
    expect(getWorkspacePermissions(owner)).toEqual([
      TEAM_PERMISSIONS.ACCESS_DASHBOARD,
      TEAM_PERMISSIONS.ACCESS_BILLING,
      TEAM_PERMISSIONS.EDIT_TEAM_SETTINGS,
      TEAM_PERMISSIONS.MANAGE_API_KEYS,
    ]);
    expect(getWorkspacePermissions({ ...owner, permissions: [TEAM_PERMISSIONS.ACCESS_DASHBOARD] }))
      .toEqual([TEAM_PERMISSIONS.ACCESS_DASHBOARD]);
  });

  it("refuses a foreign member, a custom owner label and a downgraded personal owner", () => {
    expect(getWorkspacePermissions({ ...owner, userId: "foreign" })).toEqual([]);
    expect(getWorkspacePermissions({ ...owner, isSystemRole: false })).toEqual([]);
    expect(getWorkspacePermissions({ ...owner, roleId: SYSTEM_ROLES_ENUM.MEMBER })).toEqual([]);
  });

  it("preserves shared role permissions and allows new collaboration only in teams mode", () => {
    expect(getWorkspacePermissions({ ...owner, personalOwnerId: null })).toEqual(ownerPermissions);
    expect(isSharedWorkspaceCreationEnabled("teams")).toBe(true);
    expect(isSharedWorkspaceCreationEnabled("personal")).toBe(false);
  });

  it("preserves resource add-ons while refusing personal seat-only purchases", () => {
    expect(isWorkspaceAddonAvailable({ kind: "personal", limits: { seats: 1 } })).toBe(false);
    expect(isWorkspaceAddonAvailable({ kind: "personal", limits: { projects: 10 } })).toBe(true);
    expect(isWorkspaceAddonAvailable({ kind: "personal", limits: { seats: 1, projects: 10 } })).toBe(true);
    expect(isWorkspaceAddonAvailable({ kind: "personal" })).toBe(true);
    expect(isWorkspaceAddonAvailable({ kind: "shared", limits: { seats: 1 } })).toBe(true);
  });
});

describe("workspace selection", () => {
  const shared = { id: "shared", kind: "shared" as const };
  const personal = { id: "personal", kind: "personal" as const };
  const teams = [shared, personal];

  it("defaults to personal regardless of membership order or a lost shared selection", () => {
    expect(selectWorkspace({ teams, mode: "teams" })).toBe(personal);
    expect(selectWorkspace({ teams, selectedTeamId: "revoked", mode: "teams" })).toBe(personal);
    expect(selectWorkspace({ teams: [], mode: "teams" })).toBeUndefined();
  });

  it("preserves an explicit shared selection only when generic navigation allows it", () => {
    expect(selectWorkspace({ teams, selectedTeamId: shared.id, mode: "teams" })).toBe(shared);
    expect(selectWorkspace({ teams, selectedTeamId: shared.id, mode: "personal" })).toBe(personal);
    expect(selectWorkspace({ teams: [shared], selectedTeamId: shared.id, mode: "personal" })).toBeUndefined();
  });
});
