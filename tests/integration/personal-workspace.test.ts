/// <reference types="@cloudflare/vitest-plugin/types" />
import { createSessionIdentityRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";
/** @aiPurpose Verify personal tenant provisioning and live native browser workspace identity. */

import { eq } from "drizzle-orm";
import { expect, test } from "vitest";

import { MAX_TEAMS_CREATED_PER_USER, MAX_TEAMS_JOINED_PER_USER } from "@xsaas/app/config/constants.ts";
import { DEFAULT_PLAN_ID, PAID_PLAN_IDS } from "@xsaas/app/config/constants/plans.ts";
import { SYSTEM_ROLES_ENUM, TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { authSessionTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { createApplicationSessionLifecycle } from "@xsaas/saas-server/composition/identity/session-lifecycle.ts";
import { createApplicationPersonalWorkspaceService } from "@xsaas/saas-server/composition/teams/workspaces.ts";
import { getSessionFromRequestCookies } from "@xsaas/saas-vinext/utils/auth.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { createSessionIdentityReader } from "@xsaas/saas-vinext/utils/session-user.ts";

import { createNativeSession, getCurrentSessionForCookie } from "./helpers/session-probe";

const db = getDB();

test("concurrent fresh-user provisioning converges on one complete personal tenant", async () => {
  const user = await seedUser();
  const workspacesService = createApplicationPersonalWorkspaceService();
  const workspaces = await Promise.all(Array.from({ length: 5 }, () => workspacesService.ensurePersonalWorkspace({ userId: user.id })));
  const personal = workspaces[0];

  expect(personal).toMatchObject({ personalOwnerId: user.id, subscriptionPlanId: DEFAULT_PLAN_ID });
  expect(new Set(workspaces.map((workspace) => workspace?.id)).size).toBe(1);
  await expect(workspacesService.ensurePersonalWorkspace({ userId: user.id })).resolves.toEqual(personal);

  const tenants = await db.query.teamTable.findMany({ where: { personalOwnerId: user.id } });
  const memberships = await db.query.teamMembershipTable.findMany({ where: { userId: user.id } });
  expect(tenants).toHaveLength(1);
  expect(memberships).toHaveLength(1);
  expect(memberships[0]).toMatchObject({
    teamId: personal?.id, roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1, isActive: 1, expiresAt: null,
  });

  const teams = await createSessionIdentityReader({ repo: createSessionIdentityRepo({ db }), workspaces: workspacesService }).getUserTeamsWithPermissions(user.id);
  expect(teams).toHaveLength(1);
  expect(teams[0]).toMatchObject({ id: personal?.id, kind: "personal" });
  expect(teams[0]?.permissions).toContain(TEAM_PERMISSIONS.ACCESS_BILLING);
  expect(teams[0]?.permissions).not.toContain(TEAM_PERMISSIONS.INVITE_MEMBERS);
});

test.each(["missing", "unverified", "banned"])("%s users acquire no tenant or owner membership", async (state) => {
  const userId = state === "missing"
    ? `usr_${createRandomId()}`
    : (await seedUser({ verified: state !== "unverified", banned: state === "banned" })).id;

  await expect(createApplicationPersonalWorkspaceService().ensurePersonalWorkspace({ userId })).resolves.toBeNull();
  expect(await db.query.teamTable.findMany({ where: { personalOwnerId: userId } })).toHaveLength(0);
  expect(await db.query.teamMembershipTable.findMany({ where: { userId } })).toHaveLength(0);
});

test.skipIf(PAID_PLAN_IDS.length === 0)("existing user at shared caps keeps every paid shared row and gains independent personal ownership", async () => {
  const user = await seedUser();
  const shared = [];
  const count = Math.max(MAX_TEAMS_CREATED_PER_USER, MAX_TEAMS_JOINED_PER_USER);
  for (let index = 0; index < count; index++) {
    const [team] = await db.insert(teamTable).values({
      name: "Existing shared workspace",
      slug: createRandomId(),
      subscriptionPlanId: PAID_PLAN_IDS[0],
      subscriptionStatus: "active",
      stripeCustomerId: `cus_${createRandomId()}`,
      stripeSubscriptionId: `sub_${createRandomId()}`,
      planExpiresAt: new Date(Date.now() + 86_400_000),
      trialUsedAt: new Date(),
    }).returning();
    await db.insert(teamMembershipTable).values({
      teamId: team.id,
      userId: user.id,
      roleId: index < MAX_TEAMS_CREATED_PER_USER ? SYSTEM_ROLES_ENUM.OWNER : SYSTEM_ROLES_ENUM.MEMBER,
      isSystemRole: 1,
      invitedBy: user.id,
      joinedAt: new Date(),
      isActive: 1,
    });
    shared.push(team);
  }
  const membershipsBefore = await db.query.teamMembershipTable.findMany({ where: { userId: user.id } });

  const workspaces = createApplicationPersonalWorkspaceService();
  const results = await Promise.all(Array.from({ length: 3 }, () => workspaces.ensurePersonalWorkspace({ userId: user.id })));
  expect(new Set(results.map((team) => team?.id)).size).toBe(1);
  expect(results[0]).toMatchObject({
    subscriptionPlanId: DEFAULT_PLAN_ID, stripeCustomerId: null, stripeSubscriptionId: null, trialUsedAt: null,
  });
  expect(await db.query.teamTable.findMany({ where: { id: { in: shared.map((team) => team.id) } } }))
    .toEqual(expect.arrayContaining(shared));
  expect(await db.query.teamMembershipTable.findMany({ where: { userId: user.id } }))
    .toEqual(expect.arrayContaining(membershipsBefore));
});

test("membership statement failure rolls back the personal tenant and a later hydration retries successfully", async () => {
  const user = await seedUser();
  const workspaces = createApplicationPersonalWorkspaceService();
  await db.$client.prepare(`CREATE TRIGGER fail_personal_owner_membership
    BEFORE INSERT ON team_membership
    BEGIN SELECT RAISE(ABORT, 'injected personal membership failure'); END`).run();
  try {
    await expect(workspaces.ensurePersonalWorkspace({ userId: user.id })).rejects.toThrow("injected personal membership failure");
    expect(await db.query.teamTable.findMany({ where: { personalOwnerId: user.id } })).toHaveLength(0);
    expect(await db.query.teamMembershipTable.findMany({ where: { userId: user.id } })).toHaveLength(0);
  } finally {
    await db.$client.prepare("DROP TRIGGER fail_personal_owner_membership").run();
  }

  const teams = await createSessionIdentityReader({ repo: createSessionIdentityRepo({ db }), workspaces }).getUserTeamsWithPermissions(user.id);
  expect(teams).toHaveLength(1);
  expect(teams[0]?.kind).toBe("personal");
});

test.each(["missing", "expiring"])("%s durable personal owner membership fails closed without replacing the tenant", async (state) => {
  const user = await seedUser();
  const [team] = await db.insert(teamTable).values({
    name: "Incomplete personal workspace", slug: createRandomId(), personalOwnerId: user.id,
  }).returning();

  if (state === "expiring") {
    await db.insert(teamMembershipTable).values({
      teamId: team.id,
      userId: user.id,
      roleId: SYSTEM_ROLES_ENUM.OWNER,
      isSystemRole: 1,
      isActive: 1,
      expiresAt: new Date(Date.now() + 3600_000),
    });
  }

  await expect(createApplicationPersonalWorkspaceService().ensurePersonalWorkspace({ userId: user.id })).rejects.toThrow("permanent owner membership");
  expect(await db.query.teamTable.findMany({ where: { personalOwnerId: user.id } })).toMatchObject([{ id: team.id }]);
});

test("an existing native session sees live verification and provisions personal ownership", async () => {
  const user = await seedUser();
  const { cookie } = await createNativeSession(user.id);
  await db.update(userTable).set({ emailVerified: false, emailVerifiedAt: null }).where(eq(userTable.id, user.id));

  const unverified = await getCurrentSessionForCookie(cookie);
  expect(unverified?.user.emailVerified).toBe(false);
  expect(unverified?.teams).toHaveLength(0);
  expect(await db.query.teamTable.findMany({ where: { personalOwnerId: user.id } })).toHaveLength(0);

  await db.update(userTable).set({ emailVerified: true, emailVerifiedAt: new Date() }).where(eq(userTable.id, user.id));
  await createApplicationSessionLifecycle().updateAllSessionsOfUser(user.id);

  const verified = await getCurrentSessionForCookie(cookie);
  expect(verified?.user.emailVerified).toBe(true);
  expect(verified?.teams).toHaveLength(1);
  expect(verified?.teams?.[0]?.kind).toBe("personal");
  expect(verified?.selectedTeam).toBe(verified?.teams?.[0]?.id);
});

test("a native browser session acquires personal ownership on its first read", async () => {
  const user = await seedUser();
  const { session: stored, cookie } = await createNativeSession(user.id);
  const session = await getSessionFromRequestCookies(new Request("https://example.com", {
    headers: { cookie },
  }));

  expect(session?.id).toBe(stored.id);
  expect(session?.teams).toHaveLength(1);
  expect(session?.teams?.[0]?.kind).toBe("personal");
  expect(session?.selectedTeam).toBe(session?.teams?.[0]?.id);
});

test.each(["expiry", "revocation"])("a signed native cookie loses authentication after %s", async (state) => {
  const user = await seedUser();
  const { session, cookie } = await createNativeSession(user.id);
  expect(await getCurrentSessionForCookie(cookie)).toMatchObject({ id: session.id });

  if (state === "expiry") {
    await db.update(authSessionTable).set({ expiresAt: new Date(Date.now() - 60_000) }).where(eq(authSessionTable.id, session.id));
  } else {
    await createApplicationSessionLifecycle().deleteSession({ sessionId: session.id, userId: user.id });
  }

  expect(await getCurrentSessionForCookie(cookie)).toBeNull();
});

async function seedUser({ verified = true, banned = false }: { verified?: boolean; banned?: boolean } = {}) {
  const [user] = await db.insert(userTable).values({
    email: `${createRandomId()}@example.com`,
    emailVerified: verified,
    emailVerifiedAt: verified ? new Date() : null,
    bannedAt: banned ? new Date() : null,
  }).returning();
  return user;
}
