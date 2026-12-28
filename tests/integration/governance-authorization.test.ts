/// <reference types="@cloudflare/vitest-plugin/types" />
import { createApplicationTeamService } from "@xsaas/saas-server/composition/teams/index.ts";
/** @aiPurpose Verify invitation tenant isolation through real authorization and D1 without deriving expected refusals from implementation policy. */

import { asc, inArray } from "drizzle-orm";
import { expect, test } from "vitest";

import { SYSTEM_ROLES_ENUM, TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { teamInvitationTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { runWithPrincipal, type OAuthGrantPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { hashInvitationToken } from "@xsaas/saas-server/modules/teams/tokens/index.ts";

import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { requireTeamPermission } from "@xsaas/saas-server/composition/teams/authority.ts";

const db = getDB();

test("governance/authorization-invitation-tenant: an authorized team cannot revoke another tenant's invitation", async () => {
  const [caller, foreignOwner] = await db.insert(userTable).values([
    { email: `${createRandomId().toLowerCase()}@example.com`, emailVerified: true, emailVerifiedAt: new Date() },
    { email: `${createRandomId().toLowerCase()}@example.com`, emailVerified: true, emailVerifiedAt: new Date() },
  ]).returning();
  const [callerTeam, foreignTeam] = await db.insert(teamTable).values([
    { name: "Authorized tenant", slug: createRandomId() },
    { name: "Foreign tenant", slug: createRandomId() },
  ]).returning();
  await db.insert(teamMembershipTable).values([
    {
      teamId: callerTeam.id, userId: caller.id, roleId: SYSTEM_ROLES_ENUM.OWNER,
      isSystemRole: 1, isActive: 1,
    },
    {
      teamId: foreignTeam.id, userId: foreignOwner.id, roleId: SYSTEM_ROLES_ENUM.OWNER,
      isSystemRole: 1, isActive: 1,
    },
  ]);

  const [callerTokenHash, foreignTokenHash] = await Promise.all([
    hashInvitationToken(createRandomId()),
    hashInvitationToken(createRandomId()),
  ]);
  const email = `${createRandomId().toLowerCase()}@example.com`;
  const expiresAt = new Date(Date.now() + 60_000);
  const [callerInvitation, foreignInvitation] = await db.insert(teamInvitationTable).values([
    {
      teamId: callerTeam.id, email, roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: 1,
      token: callerTokenHash, invitedBy: caller.id, expiresAt,
    },
    {
      teamId: foreignTeam.id, email, roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: 1,
      token: foreignTokenHash, invitedBy: foreignOwner.id, expiresAt,
    },
  ]).returning();

  const principal: OAuthGrantPrincipal = {
    kind: "oauth-grant", clientId: createRandomId(), userId: caller.id, user: caller,
    teams: [], scopes: ["invites:write"], audience: { type: "team", teamId: callerTeam.id },
  };
  const teamIds = [callerTeam.id, foreignTeam.id];
  const before = await readTenantState({ teamIds });
  expect(before.invitations).toHaveLength(2);
  expect(before.memberships).toHaveLength(2);
  expect(before.teams).toHaveLength(2);
  expect(foreignInvitation).toMatchObject({ teamId: foreignTeam.id, acceptedAt: null });

  await runWithPrincipal(principal, async () => {
    await expect(requireTeamPermission(callerTeam.id, TEAM_PERMISSIONS.INVITE_MEMBERS))
      .resolves.toMatchObject({ userId: caller.id });

    // Tenant isolation is the oracle: authorizing A never authorizes an invitation owned by B.
    await expect(createApplicationTeamService().revokeTeamInvitation({
      teamId: callerTeam.id, invitationId: foreignInvitation.id,
    })).rejects.toMatchObject({
      code: "NOT_FOUND", messageKey: "Client.Dashboard.Teams.errorInvitationNotFound",
    });
    expect(await readTenantState({ teamIds })).toEqual(before);

    await expect(createApplicationTeamService().revokeTeamInvitation({
      teamId: callerTeam.id, invitationId: callerInvitation.id,
    })).resolves.toEqual({ success: true });
  });

  const after = await readTenantState({ teamIds });
  expect(after.invitations).toEqual([foreignInvitation]);
  expect(after.memberships).toEqual(before.memberships);
  expect(after.teams).toEqual(before.teams);
});

async function readTenantState({ teamIds }: { teamIds: string[] }) {
  const [invitations, memberships, teams] = await Promise.all([
    db.select().from(teamInvitationTable)
      .where(inArray(teamInvitationTable.teamId, teamIds)).orderBy(asc(teamInvitationTable.id)),
    db.select().from(teamMembershipTable)
      .where(inArray(teamMembershipTable.teamId, teamIds)).orderBy(asc(teamMembershipTable.id)),
    db.select().from(teamTable).where(inArray(teamTable.id, teamIds)).orderBy(asc(teamTable.id)),
  ]);
  return { invitations, memberships, teams };
}
