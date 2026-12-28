/** @aiPurpose Verify semantic team/personal Repo atomicity directly against migrated D1. */
import { expect, test } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { teamInvitationTable, teamMembershipTable, userTable } from "@xsaas/app/db/schema.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { createTeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import { createPersonalWorkspaceRepo } from "@xsaas/saas-server/modules/workspaces/repository/index.ts";

const now = new Date("2035-01-01T00:00:00Z");
const db = getDB();
const repo = createTeamRepo({ db });
const personal = createPersonalWorkspaceRepo({ db });

test("shared creation elects one winner at the capacity boundary and creates its owner graph", async () => {
  const user = await createUser();
  const commands = [createCommand(user.id), createCommand(user.id)];
  const outcomes = await Promise.all(commands.map((command) => repo.createSharedTeamAtomically(command)));
  expect(outcomes.sort()).toEqual(["capacity", "created"]);
  expect(await repo.getUserTeamCounts({ userId: user.id, now })).toEqual({ teamsOwned: 1, teamsJoined: 1 });
  for (const command of commands) {
    const team = await repo.getTeam(command.teamId);
    const member = await repo.findMembership({ teamId: command.teamId, userId: user.id });
    expect(Boolean(member)).toBe(Boolean(team));
  }
});

test("a child foreign-key failure rolls back the new team and remains a storage failure", async () => {
  const command = createCommand(`missing-${crypto.randomUUID()}`);
  await expect(repo.createSharedTeamAtomically(command)).rejects.toThrow();
  expect(await repo.getTeam(command.teamId)).toBeUndefined();
});

test("failed acceptance leaves its pending invitation available and grants no membership", async () => {
  const owner = await createUser();
  const invitee = await createUser();
  const command = createCommand(owner.id);
  expect(await repo.createSharedTeamAtomically(command)).toBe("created");
  const [invitation] = await db.insert(teamInvitationTable).values({
    teamId: command.teamId, email: invitee.email!, roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: 1,
    token: crypto.randomUUID(), invitedBy: owner.id, expiresAt: new Date(now.getTime() + 60_000),
  }).returning();
  const stored = await repo.findInvitation({ invitationId: invitation.id, email: invitee.email! });
  if (!stored) {
    throw new Error("Fixture invitation missing");
  }
  const acceptance = { invitation: stored, membershipId: crypto.randomUUID(), userId: invitee.id,
    roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: true, now, maxJoined: 0 };
  expect(await repo.acceptInvitationAtomically(acceptance)).toBe("capacity");
  expect(await repo.findMembership({ teamId: command.teamId, userId: invitee.id })).toBeUndefined();
  expect((await repo.findInvitation({ invitationId: invitation.id, email: invitee.email! }))?.acceptedAt).toBeNull();
  expect(await repo.acceptInvitationAtomically({ ...acceptance, maxJoined: 1 })).toBe("accepted");
  expect((await repo.findInvitation({ invitationId: invitation.id, email: invitee.email! }))?.acceptedAt).toEqual(now);
});

test("reactivation and invitation acceptance commit together while capacity rejection changes neither", async () => {
  const owner = await createUser();
  const invitee = await createUser();
  const command = createCommand(owner.id);
  expect(await repo.createSharedTeamAtomically(command)).toBe("created");
  await db.insert(teamMembershipTable).values({ teamId: command.teamId, userId: invitee.id,
    roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: 1, isActive: 0 });
  const [invitation] = await db.insert(teamInvitationTable).values({ teamId: command.teamId,
    email: invitee.email!, token: crypto.randomUUID(), roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: 1,
    invitedBy: owner.id, expiresAt: new Date(now.getTime() + 60_000),
  }).returning();
  const stored = await repo.findInvitation({ invitationId: invitation.id, email: invitee.email! });
  if (!stored) {
    throw new Error("Fixture invitation missing");
  }
  const acceptance = { invitation: stored, userId: invitee.id, roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: true, now, maxJoined: 0 };
  expect(await repo.reactivateMembershipAtomically(acceptance)).toBe(false);
  expect((await repo.findMembership({ teamId: command.teamId, userId: invitee.id }))?.isActive).toBe(0);
  expect((await repo.findInvitation({ invitationId: invitation.id, email: invitee.email! }))?.acceptedAt).toBeNull();
  expect(await repo.reactivateMembershipAtomically({ ...acceptance, maxJoined: 1 })).toBe(true);
  expect((await repo.findInvitation({ invitationId: invitation.id, email: invitee.email! }))?.acceptedAt).toEqual(now);
});

test("personal provisioning elects one complete permanent owner graph and refuses ineligible users", async () => {
  const user = await createUser();
  const commands = [createCommand(user.id), createCommand(user.id)];
  await Promise.all(commands.map((command) => personal.provisionAtomically(command)));
  const result = await personal.readWorkspace(user.id);
  expect(result?.team.personalOwnerId).toBe(user.id);
  expect(result?.membership).toMatchObject({ isActive: 1, expiresAt: null, isSystemRole: 1, roleId: SYSTEM_ROLES_ENUM.OWNER });
  expect((await repo.listUserMemberships(user.id)).length).toBe(1);
  const unverified = await createUser({ verified: false });
  await personal.provisionAtomically(createCommand(unverified.id));
  expect(await personal.readWorkspace(unverified.id)).toBeNull();
});

async function createUser({ verified = true }: { verified?: boolean } = {}) {
  const [user] = await db.insert(userTable).values({ email: `${crypto.randomUUID()}@example.test`, emailVerified: verified }).returning();
  return user;
}

function createCommand(userId: string) {
  return { userId, teamId: `team_${crypto.randomUUID()}`, membershipId: `tmem_${crypto.randomUUID()}`,
    name: "Workspace", slug: crypto.randomUUID(), description: null, avatarUrl: null, now, maxOwned: 1, maxJoined: 1 };
}
