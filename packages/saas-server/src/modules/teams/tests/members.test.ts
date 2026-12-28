/** @aiPurpose Verify invitation PII gating and live authorization with native injected capabilities. */
import { expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { TEAM_PERMISSIONS, SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { createTeamService } from "../service";
import { fixture, NOW } from "./fixture";

test.each([false, true])("pending invitations are queried only with invite permission: %s", async (canInvite) => {
  const deps = fixture();
  deps.access.getActiveTeamMembership = vi.fn(async () => ({ teamId: "team_1", userId: "u1", kind: "shared" as const, roleId: SYSTEM_ROLES_ENUM.MEMBER,
    roleName: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: true,
    permissions: canInvite ? [TEAM_PERMISSIONS.ACCESS_DASHBOARD, TEAM_PERMISSIONS.INVITE_MEMBERS] : [TEAM_PERMISSIONS.ACCESS_DASHBOARD] }));
  deps.repo.listPendingTeamInvitations = vi.fn(async () => [{ id: "inv", email: "invitee@example.com", roleId: SYSTEM_ROLES_ENUM.MEMBER,
    isSystemRole: 1, createdAt: NOW, expiresAt: new Date(NOW.getTime() + 1000) }]);
  const result = await createTeamService(deps).getTeamMemberManagementData("team_1");
  expect(result.canRevokeInvitations).toBe(canInvite);
  expect(result.pendingInvitations).toHaveLength(canInvite ? 1 : 0);
  expect(deps.repo.listPendingTeamInvitations).toHaveBeenCalledTimes(canInvite ? 1 : 0);
});

test("a live authorization refusal stops member data reads", async () => {
  const deps = fixture();
  const refusal = new Error("membership revoked");
  deps.access.requireTeamPermission = vi.fn(async () => { throw refusal; });
  await expect(createTeamService(deps).getTeamMemberManagementData("team_1")).rejects.toBe(refusal);
  expect(deps.repo.listMembers).not.toHaveBeenCalled();
  expect(deps.repo.listPendingTeamInvitations).not.toHaveBeenCalled();
});

test("a viewer without active membership cannot read pending invitation PII", async () => {
  const deps = fixture();
  deps.access.getActiveTeamMembership = vi.fn(async () => null);

  const result = await createTeamService(deps).getTeamMemberManagementData("team_1");

  expect(deps.repo.listPendingTeamInvitations).not.toHaveBeenCalled();
  expect(result.pendingInvitations).toEqual([]);
  expect(result.canRevokeInvitations).toBe(false);
});
