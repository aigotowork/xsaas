/// <reference types="@cloudflare/vitest-plugin/types" />
import { createApplicationTeamAdministration } from "@xsaas/saas-server/composition/teams/index.ts";
import { createApplicationTeamService } from "@xsaas/saas-server/composition/teams/index.ts";
/** @aiPurpose Exercise workspace access, product modes and capacity through services on real D1. */

import { beforeEach, expect, test, vi } from "vitest";
import { eq } from "drizzle-orm";

const { state, sendInvitationEmailMock } = vi.hoisted(() => {
  const state: { session: unknown; mode: "teams" | "personal" } = { session: null, mode: "teams" };
  return { state, sendInvitationEmailMock: vi.fn(async () => {}) };
});

vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@xsaas/saas-server/composition/identity/current-session.ts")>()),
  requireVerifiedEmail: async () => state.session,
  getCurrentSession: async () => state.session,
}));
vi.mock("@xsaas/saas-server/composition/communications/email.ts", () => ({ createApplicationEmailService: () => ({ transactional: { sendTeamInvitationEmail: sendInvitationEmailMock } }) }));
vi.mock("@xsaas/saas-server/modules/workspaces/policy/index.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@xsaas/saas-server/modules/workspaces/policy/index.ts")>();
  return {
    ...actual,
    isSharedWorkspaceCreationEnabled: () => actual.isSharedWorkspaceCreationEnabled(state.mode),
  };
});

import { MAX_TEAMS_CREATED_PER_USER, MAX_TEAMS_JOINED_PER_USER } from "@xsaas/app/config/constants.ts";
import { SYSTEM_ROLES_ENUM, TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { teamInvitationTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { runWithPrincipal, type ApiKeyPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { API_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { hashInvitationToken } from "@xsaas/saas-server/modules/teams/tokens/index.ts";






import { getWorkspacePermissions } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { getActiveTeamMembership } from "@xsaas/saas-server/composition/teams/membership.ts";
import { hasTeamMembership, requireTeamPermission } from "@xsaas/saas-server/composition/teams/authority.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";

const db = getDB();

async function seedUser() {
  const email = `${createRandomId().toLowerCase()}@example.com`;
  const [user] = await db.insert(userTable).values({
    email,
    emailVerified: true, emailVerifiedAt: new Date(),
  }).returning();
  return { ...user, email };
}

function sessionFor(user: Awaited<ReturnType<typeof seedUser>>) {
  return { userId: user.id, user, teams: [] };
}

async function seedTeam({
  userId,
  personal = false,
  roleId = SYSTEM_ROLES_ENUM.OWNER,
  isActive = 1,
}: {
  userId: string;
  personal?: boolean;
  roleId?: string;
  isActive?: number;
}) {
  const [team] = await db.insert(teamTable).values({
    name: "Workspace policy fixture",
    slug: createRandomId(),
    personalOwnerId: personal ? userId : null,
  }).returning();
  await db.insert(teamMembershipTable).values({
    teamId: team.id,
    userId,
    roleId,
    isSystemRole: 1,
    invitedBy: userId,
    joinedAt: new Date(),
    isActive,
  });
  return team;
}

async function seedInvitation({ teamId, invitee, invitedBy }: {
  teamId: string;
  invitee: Awaited<ReturnType<typeof seedUser>>;
  invitedBy: string;
}) {
  const token = createRandomId();
  const [invitation] = await db.insert(teamInvitationTable).values({
    teamId,
    email: invitee.email,
    roleId: SYSTEM_ROLES_ENUM.MEMBER,
    isSystemRole: 1,
    token: await hashInvitationToken(token),
    invitedBy,
    expiresAt: new Date(Date.now() + 60_000),
  }).returning();
  return { ...invitation, rawToken: token };
}

beforeEach(() => {
  state.session = null;
  state.mode = "teams";
  sendInvitationEmailMock.mockClear();
});

test("personal owners retain resource/billing/key access and cannot collaborate or remove their membership", async () => {
  const owner = await seedUser();
  const personal = await seedTeam({ userId: owner.id, personal: true });
  state.session = sessionFor(owner);

  const membership = await getActiveTeamMembership({ teamId: personal.id, userId: owner.id });
  const expectedPermissions = getWorkspacePermissions({
    personalOwnerId: owner.id,
    userId: owner.id,
    roleId: SYSTEM_ROLES_ENUM.OWNER,
    isSystemRole: true,
    permissions: Object.values(TEAM_PERMISSIONS),
  });
  expect(membership?.permissions).toEqual(expectedPermissions);
  for (const permission of expectedPermissions) {
    await expect(requireTeamPermission(personal.id, permission)).resolves.toBeTruthy();
  }
  await expect(createApplicationTeamService().inviteUserToTeam({
    teamId: personal.id, email: "invitee@example.com", roleId: SYSTEM_ROLES_ENUM.MEMBER,
  })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(createApplicationTeamService().removeTeamMember({ teamId: personal.id, userId: owner.id }))
    .rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(createApplicationTeamAdministration().deleteTeamMembership({ teamId: personal.id, userId: owner.id }))
    .rejects.toMatchObject({ code: "FORBIDDEN", messageKey: "Client.Dashboard.Teams.errorCannotRemoveOwner" });
  expect(await createApplicationTeamService().listTeamRoles(personal.id)).toEqual([{
    roleId: SYSTEM_ROLES_ENUM.OWNER,
    name: null,
    isSystemRole: true,
    isAssignable: false,
    permissions: expectedPermissions,
  }]);
  expect(await createApplicationTeamService().getTeamForCaller(personal.id)).toMatchObject({ id: personal.id, kind: "personal" });
  expect(sendInvitationEmailMock).not.toHaveBeenCalled();
});

test("a foreign personal membership and stale bearer owner snapshot grant no access", async () => {
  const owner = await seedUser();
  const foreign = await seedUser();
  const personal = await seedTeam({ userId: owner.id, personal: true });
  await db.insert(teamMembershipTable).values({
    teamId: personal.id, userId: foreign.id, roleId: SYSTEM_ROLES_ENUM.OWNER,
    isSystemRole: 1, isActive: 1, invitedBy: owner.id,
  });
  state.session = sessionFor(foreign);
  const staleTeam = {
    id: personal.id, kind: "personal" as const, name: personal.name, slug: personal.slug,
    role: { id: SYSTEM_ROLES_ENUM.OWNER, name: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: true },
    permissions: Object.values(TEAM_PERMISSIONS), planId: null, subscriptionStatus: null,
  };
  const principal: ApiKeyPrincipal = {
    kind: "api-key", keyId: "stale-key", userId: foreign.id, user: foreign,
    teams: [staleTeam], scopes: [...API_SCOPE_NAMES], audience: { type: "team", teamId: personal.id },
  };
  await runWithPrincipal(principal, async () => {
    expect(await hasTeamMembership(personal.id)).toEqual({ hasAccess: false, session: undefined });
    expect(await getActiveTeamMembership({ teamId: personal.id, userId: foreign.id })).toBeNull();
    expect(await createApplicationTeamService().getUserTeams()).toEqual([]);
    await expect(createApplicationTeamService().getTeamForCaller(personal.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(requireTeamPermission(personal.id, TEAM_PERMISSIONS.ACCESS_BILLING))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

test("a personal owner's downgraded or inactive membership fails closed, including admin mutation", async () => {
  const owner = await seedUser();
  const personal = await seedTeam({ userId: owner.id, personal: true, roleId: SYSTEM_ROLES_ENUM.MEMBER });
  state.session = sessionFor(owner);
  expect(await getActiveTeamMembership({ teamId: personal.id, userId: owner.id })).toBeNull();
  expect(await createApplicationTeamService().getUserTeams()).toEqual([]);
  await expect(createApplicationTeamAdministration().deleteTeamMembership({ teamId: personal.id, userId: owner.id }))
    .rejects.toMatchObject({ code: "FORBIDDEN" });
  await db.update(teamMembershipTable).set({ roleId: SYSTEM_ROLES_ENUM.OWNER, isActive: 0 })
    .where(eq(teamMembershipTable.teamId, personal.id));
  expect(await getActiveTeamMembership({ teamId: personal.id, userId: owner.id })).toBeNull();
  await db.update(teamMembershipTable).set({ isActive: 1, expiresAt: new Date(Date.now() + 60_000) })
    .where(eq(teamMembershipTable.teamId, personal.id));
  expect(await getActiveTeamMembership({ teamId: personal.id, userId: owner.id })).toBeNull();
  expect(await createApplicationTeamService().getUserTeams()).toEqual([]);
  expect(await db.query.teamMembershipTable.findMany({ where: { teamId: personal.id } })).toHaveLength(1);
});

test("crafted personal invitations cannot be accepted by token or id", async () => {
  const owner = await seedUser();
  const invitee = await seedUser();
  const personal = await seedTeam({ userId: owner.id, personal: true });
  const invitation = await seedInvitation({ teamId: personal.id, invitee, invitedBy: owner.id });
  state.session = sessionFor(invitee);
  await expect(createApplicationTeamService().acceptTeamInvitationById({ invitationId: invitation.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(createApplicationTeamService().acceptTeamInvitationByToken({ token: invitation.rawToken })).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(await db.query.teamInvitationTable.findFirst({ where: { id: invitation.id } }))
    .toMatchObject({ acceptedAt: null });
  expect(await db.query.teamMembershipTable.findMany({ where: { teamId: personal.id } })).toHaveLength(1);
});

test("personal mode blocks new collaboration and preserves historical shared reads, billing and administration", async () => {
  const owner = await seedUser();
  const invitee = await seedUser();
  const shared = await seedTeam({ userId: owner.id });
  const invitation = await seedInvitation({ teamId: shared.id, invitee, invitedBy: owner.id });
  state.mode = "personal";
  state.session = sessionFor(owner);

  await expect(createApplicationTeamService().createTeam({ name: "Disabled collaboration" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(createApplicationTeamService().inviteUserToTeam({
    teamId: shared.id, email: invitee.email, roleId: SYSTEM_ROLES_ENUM.MEMBER,
  })).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(await createApplicationTeamService().getTeamForCaller(shared.id)).toMatchObject({ id: shared.id, kind: "shared" });
  await expect(requireTeamPermission(shared.id, TEAM_PERMISSIONS.ACCESS_BILLING)).resolves.toBeTruthy();
  await expect(createApplicationTeamService().renameTeam({ teamId: shared.id, name: "Historical shared workspace" }))
    .resolves.toMatchObject({ kind: "shared", name: "Historical shared workspace" });
  expect((await createApplicationTeamService().listTeamRoles(shared.id)).every((role) => !role.isAssignable)).toBe(true);

  state.session = sessionFor(invitee);
  await expect(createApplicationTeamService().acceptTeamInvitationById({ invitationId: invitation.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(createApplicationTeamService().acceptTeamInvitationByToken({ token: invitation.rawToken })).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(await db.query.teamInvitationTable.findFirst({ where: { id: invitation.id } }))
    .toMatchObject({ acceptedAt: null });

  state.session = sessionFor(owner);
  await expect(createApplicationTeamService().revokeTeamInvitation({ teamId: shared.id, invitationId: invitation.id }))
    .resolves.toEqual({ success: true });
  await db.insert(teamMembershipTable).values({
    teamId: shared.id, userId: invitee.id, roleId: SYSTEM_ROLES_ENUM.MEMBER,
    isSystemRole: 1, invitedBy: owner.id, isActive: 1,
  });
  await expect(createApplicationTeamService().removeTeamMember({ teamId: shared.id, userId: invitee.id }))
    .resolves.toEqual({ success: true });
  expect(await db.query.teamTable.findFirst({ where: { id: shared.id } })).toMatchObject({
    personalOwnerId: null, stripeCustomerId: shared.stripeCustomerId,
    stripeSubscriptionId: shared.stripeSubscriptionId,
  });
  expect(sendInvitationEmailMock).not.toHaveBeenCalled();
});

test("personal ownership consumes no shared create capacity in friendly counts or concurrent SQL guards", async () => {
  const owner = await seedUser();
  const personal = await seedTeam({ userId: owner.id, personal: true });
  state.session = sessionFor(owner);
  const capacity = Math.min(MAX_TEAMS_CREATED_PER_USER, MAX_TEAMS_JOINED_PER_USER);
  const results = await Promise.allSettled(Array.from({ length: capacity + 2 }, () =>
    createApplicationTeamService().createTeam({ name: `Shared ${createRandomId()}` }),
  ));
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(capacity);
  expect(await db.query.teamMembershipTable.findMany({ where: { userId: owner.id } }))
    .toHaveLength(capacity + 1);
  expect(await createApplicationTeamService().getTeamForCaller(personal.id)).toMatchObject({ kind: "personal" });
  await expect(createApplicationTeamService().createTeam({ name: "Over capacity" })).rejects.toMatchObject({ code: "FORBIDDEN" });
});

test.each([false, true])("personal membership consumes no shared acceptance slot (reactivate=%s)", async (reactivate) => {
  const invitee = await seedUser();
  const owner = await seedUser();
  await seedTeam({ userId: invitee.id, personal: true });
  for (let index = 0; index < MAX_TEAMS_JOINED_PER_USER - 1; index++) {
    await seedTeam({ userId: invitee.id, roleId: SYSTEM_ROLES_ENUM.MEMBER });
  }
  const invitations = [];
  for (let index = 0; index < 2; index++) {
    const target = await seedTeam({ userId: owner.id });
    if (reactivate) {
      await db.insert(teamMembershipTable).values({
        teamId: target.id, userId: invitee.id, roleId: SYSTEM_ROLES_ENUM.MEMBER,
        isSystemRole: 1, isActive: 0, invitedBy: owner.id,
      });
    }
    invitations.push(await seedInvitation({ teamId: target.id, invitee, invitedBy: owner.id }));
  }
  state.session = sessionFor(invitee);
  const results = await Promise.allSettled(invitations.map((invitation) => createApplicationTeamService().acceptTeamInvitationById({ invitationId: invitation.id })));
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  const memberships = await db.query.teamMembershipTable.findMany({ where: { userId: invitee.id, isActive: 1 } });
  expect(memberships).toHaveLength(MAX_TEAMS_JOINED_PER_USER + 1);
  const accepted = await db.query.teamInvitationTable.findMany({
    where: { acceptedBy: invitee.id, acceptedAt: { isNotNull: true } },
  });
  expect(accepted).toHaveLength(1);
});
