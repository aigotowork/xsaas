/** @aiPurpose Verify isolated tenant policies, durable effects and invitation outcomes through native ports. */
import { expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { MAX_TEAMS_CREATED_PER_USER, MAX_TEAMS_JOINED_PER_USER } from "@xsaas/app/config/constants.ts";
import { createTeamService } from "../service";
import { createTeamAdministration } from "../administration";
import { fixture, NOW, workspace } from "./fixture";
import type { StoredInvitation } from "@xsaas/saas-server/modules/teams/repository/index.ts";

const invitation: StoredInvitation = { id: "inv", teamId: "team_1", email: "user@example.com", roleId: SYSTEM_ROLES_ENUM.MEMBER,
  isSystemRole: 1, invitedBy: "inviter", createdAt: NOW, expiresAt: new Date(NOW.getTime() + 10000), acceptedAt: null,
  team: { slug: "workspace", personalOwnerId: null } };

test("independent services retain their own identity, repo and audience", async () => {
  const first = fixture();
  first.repo.listUserMemberships = vi.fn(async () => [{ id: "membership", teamId: "team_1", userId: "u1", roleId: SYSTEM_ROLES_ENUM.OWNER,
    isSystemRole: 1, isActive: 1, expiresAt: null, team: workspace() }]);
  const second = fixture();
  second.repo.listUserMemberships = first.repo.listUserMemberships;
  second.access.isTeamInAudience = () => false;
  expect(await createTeamService(first).getUserTeams()).toMatchObject([{ id: "team_1" }]);
  expect(await createTeamService(second).getUserTeams()).toEqual([]);
});

test("create delegates both caps and the linked owner graph to one atomic operation", async () => {
  const deps = fixture();
  await createTeamService(deps).createTeam({ name: "New team" });
  expect(deps.repo.createSharedTeamAtomically).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    userId: "u1", teamId: "team_random", membershipId: "tmem_random", now: NOW,
    maxOwned: MAX_TEAMS_CREATED_PER_USER, maxJoined: MAX_TEAMS_JOINED_PER_USER,
  }));
});

test("an unknown create result propagates without retry or follow-up", async () => {
  const unknown = new Error("lost committed response");
  const deps = fixture({ createSharedTeamAtomically: vi.fn(async () => { throw unknown; }) });
  await expect(createTeamService(deps).createTeam({ name: "New team" })).rejects.toBe(unknown);
  expect(deps.repo.createSharedTeamAtomically).toHaveBeenCalledTimes(1);
  expect(deps.effects.recordAccountWorkspaceFact).not.toHaveBeenCalled();
});

test("blocked addresses never mint tokens, write invitations or send", async () => {
  const deps = fixture();
  deps.invitations.isEmailBlocked = vi.fn(async () => true);
  expect(await createTeamService(deps).inviteUserToTeam({ teamId: "team_1", email: "blocked@example.com", roleId: SYSTEM_ROLES_ENUM.MEMBER })).toEqual({ success: true });
  expect(deps.generateInvitationToken).not.toHaveBeenCalled();
  expect(deps.repo.findPendingInvitation).not.toHaveBeenCalled();
  expect(deps.invitations.sendInvitation).not.toHaveBeenCalled();
});

test("a concurrent invitation collision never emails the losing token", async () => {
  const deps = fixture({ insertInvitationWithinSeatCap: vi.fn(async () => "collision" as const) });
  expect(await createTeamService(deps).inviteUserToTeam({ teamId: "team_1", email: "new@example.com", roleId: SYSTEM_ROLES_ENUM.MEMBER })).toEqual({ success: true });
  expect(deps.invitations.sendInvitation).not.toHaveBeenCalled();
  expect(deps.effects.recordAccountWorkspaceFact).not.toHaveBeenCalled();
});

test("email delivery receives the original token request identity and expiry after admission", async () => {
  const deps = fixture();
  await createTeamService(deps).inviteUserToTeam({ teamId: "team_1", email: " New@Example.com ", roleId: SYSTEM_ROLES_ENUM.MEMBER });
  expect(deps.repo.insertInvitationWithinSeatCap).toHaveBeenCalledWith(expect.objectContaining({ seats: 5 }));
  expect(deps.invitations.sendInvitation).toHaveBeenCalledWith(expect.objectContaining({ email: "new@example.com", invitationToken: "raw-token",
    operation: { source: { kind: "team-invitation", id: "team_1" }, requestKey: "random", requestedAt: NOW.toISOString() } }));
});

test("ID acceptance scopes its read to normalized verified email, then commits membership and acceptance together", async () => {
  const deps = fixture({ findInvitation: vi.fn(async () => invitation) });
  const result = await createTeamService(deps).acceptTeamInvitationById({ invitationId: "inv" });
  expect(deps.repo.findInvitation).toHaveBeenCalledWith({ invitationId: "inv", email: "user@example.com" });
  expect(deps.repo.acceptInvitationAtomically).toHaveBeenCalledWith(expect.objectContaining({ invitation, now: NOW, maxJoined: MAX_TEAMS_JOINED_PER_USER }));
  expect(result).toEqual({ success: true, teamId: "team_1", teamSlug: "workspace" });
});

test("acceptance capacity refusal cannot refresh sessions or publish analytics", async () => {
  const deps = fixture({ findInvitation: vi.fn(async () => invitation), acceptInvitationAtomically: vi.fn(async () => "capacity" as const) });
  await expect(createTeamService(deps).acceptTeamInvitationById({ invitationId: "inv" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(deps.effects.updateAllSessionsOfUser).not.toHaveBeenCalled();
  expect(deps.effects.recordAccountWorkspaceFact).not.toHaveBeenCalled();
});

test.each(["token", "id"] as const)("expired %s invitations reject as a precondition before membership or effects", async (mode) => {
  const expired = { ...invitation, expiresAt: new Date(NOW.getTime() - 1) };
  const deps = fixture({ findInvitation: vi.fn(async () => expired) });
  const service = createTeamService(deps);
  const acceptance = mode === "token"
    ? service.acceptTeamInvitationByToken({ token: "expired-token" })
    : service.acceptTeamInvitationById({ invitationId: invitation.id });

  await expect(acceptance).rejects.toMatchObject({
    code: "PRECONDITION_FAILED", messageKey: "Client.Dashboard.Teams.errorInvitationExpired",
  });
  expect(deps.access.requireVerifiedEmail).toHaveBeenCalledOnce();
  expect(deps.repo.findInvitation).toHaveBeenCalledExactlyOnceWith(mode === "token"
    ? { tokenHash: "hashed-token" }
    : { invitationId: invitation.id, email: "user@example.com" });
  if (mode === "token") {
    expect(deps.hashInvitationToken).toHaveBeenCalledExactlyOnceWith("expired-token");
  } else {
    expect(deps.hashInvitationToken).not.toHaveBeenCalled();
  }
  expectInvitationRefusalHasNoEffects(deps);
});

test.each(["token", "id"] as const)("wrong-email %s invitations remain forbidden without membership or effects", async (mode) => {
  const deps = fixture({ findInvitation: vi.fn(async () => ({ ...invitation, email: "other@example.com" })) });
  const service = createTeamService(deps);
  const acceptance = mode === "token"
    ? service.acceptTeamInvitationByToken({ token: "mismatched-token" })
    : service.acceptTeamInvitationById({ invitationId: invitation.id });

  await expect(acceptance).rejects.toMatchObject({
    code: "FORBIDDEN", messageKey: "Client.Dashboard.Teams.errorInvitationWrongEmail",
  });
  expect(deps.access.requireVerifiedEmail).toHaveBeenCalledOnce();
  if (mode === "id") {
    expect(deps.repo.findInvitation).toHaveBeenCalledExactlyOnceWith({ invitationId: invitation.id, email: "user@example.com" });
  }
  expectInvitationRefusalHasNoEffects(deps);
});

test.each(["token", "id"] as const)("missing and revoked %s invitations remain not found without acceptance effects", async (mode) => {
  for (const revoked of [false, true]) {
    let stored: StoredInvitation | undefined = revoked ? invitation : undefined;
    const deps = fixture({
      findInvitation: vi.fn(async () => stored),
      revokePendingInvitation: vi.fn(async () => {
        stored = undefined;
        return true;
      }),
    });
    const service = createTeamService(deps);
    if (revoked) {
      await expect(service.revokeTeamInvitation({ teamId: invitation.teamId, invitationId: invitation.id })).resolves.toEqual({ success: true });
      expect(deps.repo.revokePendingInvitation).toHaveBeenCalledExactlyOnceWith({ teamId: invitation.teamId, invitationId: invitation.id });
    } else {
      expect(deps.repo.revokePendingInvitation).not.toHaveBeenCalled();
    }
    const acceptance = mode === "token"
      ? service.acceptTeamInvitationByToken({ token: "missing-or-revoked-token" })
      : service.acceptTeamInvitationById({ invitationId: invitation.id });

    await expect(acceptance).rejects.toMatchObject({
      code: "NOT_FOUND", messageKey: "Client.Dashboard.Teams.errorInvitationNotFound",
    });
    expect(deps.access.requireVerifiedEmail).toHaveBeenCalledOnce();
    expectInvitationRefusalHasNoEffects(deps);
  }
});

test("personal owners cannot be removed even through trusted administration", async () => {
  const deps = fixture({ findMembership: vi.fn(async () => ({ id: "m", teamId: "team_1", userId: "u1", roleId: SYSTEM_ROLES_ENUM.OWNER,
    isSystemRole: 1, isActive: 1, expiresAt: null, team: { personalOwnerId: "u1" } })) });
  await expect(createTeamAdministration(deps).deleteTeamMembership({ teamId: "team_1", userId: "u1" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(deps.repo.deleteMembership).not.toHaveBeenCalled();
});

test("every rename follow-up runs independently after the durable rename", async () => {
  const deps = fixture();
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  deps.effects.syncStripeCustomerName = vi.fn(async () => { throw new Error("provider down"); });
  deps.effects.enqueueTeamSessionsRefresh = vi.fn(async () => { throw new Error("queue down"); });
  try {
    const result = await createTeamService(deps).renameTeam({ teamId: "team_1", name: "Renamed" });
    expect(result.slug).toBe("workspace");
    expect(result.name).toBe("Renamed");
    expect(deps.effects.updateAllSessionsOfUser).toHaveBeenCalledWith("u1");
    expect(deps.effects.enqueueTeamSessionsRefresh).toHaveBeenCalledWith("team_1");
  } finally {
    log.mockRestore();
  }
});

function expectInvitationRefusalHasNoEffects(deps: ReturnType<typeof fixture>): void {
  expect(deps.invitations.assertEmailNotBlocked).not.toHaveBeenCalled();
  expect(deps.repo.findMembership).not.toHaveBeenCalled();
  expect(deps.repo.markInvitationAccepted).not.toHaveBeenCalled();
  expect(deps.repo.acceptInvitationAtomically).not.toHaveBeenCalled();
  expect(deps.repo.reactivateMembershipAtomically).not.toHaveBeenCalled();
  expect(deps.effects.updateAllSessionsOfUser).not.toHaveBeenCalled();
  expect(deps.effects.recordAccountWorkspaceFact).not.toHaveBeenCalled();
}
