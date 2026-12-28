/// <reference types="@cloudflare/vitest-plugin/types" />
/** @aiPurpose Verify D1 transaction limits and the real production membership query's indexed work on migrated local D1. */
import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { createTeamMembersQuery } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import { chunk } from "@xsaas/saas-server/runtime/utils/async/chunk.ts";

const NOISE_MEMBERS = 192;
const INSERT_BATCH_SIZE = 8;
const MAX_ROWS_READ = 32;

test("D1 rejects the interactive transaction SQL emitted by Drizzle", async () => {
  await expect(env.D1_DB.prepare("BEGIN TRANSACTION").run()).rejects.toThrow(/transaction|BEGIN|SAVEPOINT/i);
});

test("production team-members query preserves tenant and alias identity with indexed bounded work", async () => {
  const db = getDB();
  const suffix = crypto.randomUUID();
  const [team] = await db.insert(teamTable).values({ name: "Governance target", slug: `governance-target-${suffix}` }).returning();
  const [otherTeam] = await db.insert(teamTable).values({ name: "Governance noise", slug: `governance-noise-${suffix}` }).returning();
  const [member, inactive, inviter] = await db.insert(userTable).values([
    { email: `member-${suffix}@example.com` },
    { email: `inactive-${suffix}@example.com` },
    { email: `inviter-${suffix}@example.com` },
  ]).returning();
  const [activeMembership] = await db.insert(teamMembershipTable).values({ teamId: team.id, userId: member.id, roleId: SYSTEM_ROLES_ENUM.MEMBER, invitedBy: inviter.id, isActive: 1 }).returning();
  const [inactiveMembership] = await db.insert(teamMembershipTable).values({ teamId: team.id, userId: inactive.id, roleId: SYSTEM_ROLES_ENUM.GUEST, isActive: 0 }).returning();
  const expected = [
    { teamId: team.id, teamName: team.name, membershipId: activeMembership.id, membershipTeamId: team.id, membershipUserId: member.id, membershipInvitedBy: inviter.id, memberUserId: member.id, memberEmail: member.email, inviterUserId: inviter.id, inviterEmail: inviter.email, roleId: SYSTEM_ROLES_ENUM.MEMBER, isActive: 1 },
    { teamId: team.id, teamName: team.name, membershipId: inactiveMembership.id, membershipTeamId: team.id, membershipUserId: inactive.id, membershipInvitedBy: null, memberUserId: inactive.id, memberEmail: inactive.email, inviterUserId: null, inviterEmail: null, roleId: SYSTEM_ROLES_ENUM.GUEST, isActive: 0 },
  ].sort((left, right) => left.membershipId < right.membershipId ? -1 : left.membershipId > right.membershipId ? 1 : 0);

  for (const batch of chunk({ items: Array.from({ length: NOISE_MEMBERS }, (_, index) => index), size: INSERT_BATCH_SIZE })) {
    const users = await db.insert(userTable).values(batch.map((index) => ({ email: `noise-${index}-${suffix}@example.com` }))).returning({ id: userTable.id });
    await db.insert(teamMembershipTable).values(users.map((user) => ({ teamId: otherTeam.id, userId: user.id, roleId: SYSTEM_ROLES_ENUM.MEMBER })));
  }

  const evidence: { limit: number; rowsRead: number; rowsReturned: number; plan: string[] }[] = [];
  for (const limit of [1, 2, 3]) {
    const { query } = createTeamMembersQuery({ database: db, teamId: team.id, limit });
    const statement = query.toSQL();
    const result = await env.D1_DB.prepare(statement.sql).bind(...statement.params).all();
    const plan = await env.D1_DB.prepare(`EXPLAIN QUERY PLAN ${statement.sql}`).bind(...statement.params).all<{ detail: string }>();
    const details = plan.results.map((row) => row.detail);

    expect(result.results).toEqual(expected.slice(0, limit));
    expect(result.meta.rows_read).toBeGreaterThan(0);
    expect(result.meta.rows_read).toBeLessThanOrEqual(MAX_ROWS_READ);
    expect(result.meta.rows_written).toBe(0);
    expect(details.some((detail) => detail.startsWith("SEARCH team_membership ") && detail.includes("team_membership_team_user_unique"))).toBe(true);
    for (const alias of ["team", "member_user", "inviter_user"]) {
      expect(details.some((detail) => detail.startsWith(`SEARCH ${alias} `) && detail.includes("USING INDEX"))).toBe(true);
    }
    evidence.push({ limit, rowsRead: result.meta.rows_read, rowsReturned: result.results.length, plan: details });
  }
  const missing = createTeamMembersQuery({ database: db, teamId: `missing-${suffix}`, limit: 3 }).query.toSQL();
  const missingResult = await env.D1_DB.prepare(missing.sql).bind(...missing.params).all();
  expect(missingResult.results).toEqual([]);
  console.info("database-governance evidence", JSON.stringify({ unrelatedMemberships: NOISE_MEMBERS, targetMemberships: expected.length, evidence }));
});
