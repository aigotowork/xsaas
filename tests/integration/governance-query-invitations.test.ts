/// <reference types="@cloudflare/vitest-plugin/types" />
import { createApplicationTeamService } from "@xsaas/saas-server/composition/teams/index.ts";
/** @aiPurpose Pin production invitation-list results, range plans and read budgets on migrated isolated D1. */
import { env } from "cloudflare:workers";
import { afterEach, expect, test, vi } from "vitest";
import { SYSTEM_ROLES_ENUM, TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { teamInvitationTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { createPendingTeamInvitationsQuery, createPendingUserInvitationsQuery } from "@xsaas/saas-server/modules/teams/repository/index.ts";

import { chunk } from "@xsaas/saas-server/runtime/utils/async/chunk.ts";

const NOW = new Date("2030-01-01T00:00:00Z");
const NOISE_STAGES = [0, 64, 192];
const INSERT_BATCH_SIZE = 8;
const MAX_INBOX_ROWS_READ = 32;
const MAX_TEAM_ROWS_READ = 16;

const { requestUser } = vi.hoisted(() => ({ requestUser: { id: "", email: "" } }));

// Supply only the request envelope; the selected reads, relations and DTOs run against real D1.
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({
  requireVerifiedEmail: async () => ({ userId: requestUser.id, user: { email: requestUser.email } }),
}));
vi.mock("@xsaas/saas-server/composition/teams/authority.ts", () => ({
  requireTeamPermission: async () => ({ userId: requestUser.id }),
}));
vi.mock("@xsaas/saas-server/composition/teams/membership.ts", () => ({
  getActiveTeamMembership: async () => ({ permissions: [TEAM_PERMISSIONS.INVITE_MEMBERS] }),
}));

afterEach(() => {
  vi.useRealTimers();
});

test.each(["inbox", "team"] as const)("production %s invitation list keeps complete results and bounded work as irrelevant history grows", async (kind) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  const fixture = await createFixture();
  const database = getDB();
  const maxRowsRead = kind === "inbox" ? MAX_INBOX_ROWS_READ : MAX_TEAM_ROWS_READ;
  const indexName = kind === "inbox" ? "team_invitation_email_pending_idx" : "team_invitation_team_pending_idx";
  const scopeColumn = kind === "inbox" ? "email" : "teamId";
  const expectedIds = kind === "inbox" ? [fixture.early.id, fixture.late.id] : [fixture.early.id, fixture.other.id];
  const observations: { noisePerKind: number; rowsRead: number; plan: string[] }[] = [];

  function buildQuery({ scope, now = NOW }: { scope?: string; now?: Date } = {}) {
    return kind === "inbox"
      ? createPendingUserInvitationsQuery({ database, email: scope ?? fixture.recipient.email, now })
      : createPendingTeamInvitationsQuery({ database, teamId: scope ?? fixture.alpha.id, now });
  }

  let seeded = 0;
  for (const noisePerKind of NOISE_STAGES) {
    await addNoise({ fixture, from: seeded, to: noisePerKind });
    seeded = noisePerKind;
    const observation = await observe(buildQuery());
    expect(ids(observation.rows)).toEqual(expectedIds.toSorted());
    expectReadBudget({ observation, maxRowsRead });
    expect(observation.plan.some((detail) => detail.startsWith("SEARCH ") && detail.includes(indexName)
      && detail.includes(`${scopeColumn}=?`) && detail.includes("acceptedAt=?") && detail.includes("expiresAt>?"))).toBe(true);
    if (kind === "inbox") {
      for (const relatedTable of ["team", "user"]) {
        expect(observation.plan.some((detail) => detail.startsWith("SEARCH ") && detail.includes(`sqlite_autoindex_${relatedTable}_`))).toBe(true);
      }
    }
    observations.push({ noisePerKind, rowsRead: observation.rowsRead, plan: observation.plan });
  }
  expect(observations.map((observation) => observation.rowsRead)).toEqual(Array.from({ length: NOISE_STAGES.length }, () => observations[0].rowsRead));

  const alternate = await observe(buildQuery({ scope: kind === "inbox" ? fixture.otherRecipient.email : fixture.beta.id }));
  expect(ids(alternate.rows)).toEqual([kind === "inbox" ? fixture.other.id : fixture.late.id]);
  const empty = await observe(buildQuery({ scope: `missing-${fixture.suffix}` }));
  expect(empty.rows).toEqual([]);
  expect(empty.rowsWritten).toBe(0);
  expect(empty.rowsRead).toBeLessThanOrEqual(maxRowsRead);
  const later = await observe(buildQuery({ now: new Date(NOW.getTime() + 60_000) }));
  expect(ids(later.rows)).toEqual([kind === "inbox" ? fixture.late.id : fixture.other.id]);
  const expired = await observe(buildQuery({ now: new Date(NOW.getTime() + 120_000) }));
  expect(expired.rows).toEqual([]);
  for (const observation of [alternate, later, expired]) {
    expectReadBudget({ observation, maxRowsRead });
  }

  requestUser.id = fixture.recipient.id;
  requestUser.email = fixture.recipient.email;
  if (kind === "inbox") {
    const rows = await createPendingUserInvitationsQuery({ database, email: fixture.recipient.email, now: NOW });
    expect(rows.toSorted(byId)).toEqual([
      { ...fixture.early, team: teamSummary(fixture.alpha), invitedByUser: userSummary(fixture.inviter) },
      { ...fixture.late, team: teamSummary(fixture.beta), invitedByUser: userSummary(fixture.secondInviter) },
    ].toSorted(byId));
    const result = await createApplicationTeamService().getPendingInvitationsForCurrentUser();
    expect(ids(result)).toEqual(expectedIds.toSorted());
    expect(result.find((row) => row.id === fixture.early.id)).toEqual({
      id: fixture.early.id,
      teamId: fixture.alpha.id,
      team: teamSummary(fixture.alpha),
      roleId: SYSTEM_ROLES_ENUM.MEMBER,
      isSystemRole: true,
      createdAt: NOW,
      expiresAt: fixture.early.expiresAt,
      invitedBy: userSummary(fixture.inviter),
    });
    expect(result.find((row) => row.id === fixture.late.id)?.invitedBy).toEqual(userSummary(fixture.secondInviter));
    expect(result.every((row) => !Object.hasOwn(row, "token"))).toBe(true);
  } else {
    const expected = [fixture.early, fixture.other].map((row) => ({
      id: row.id, email: row.email, roleId: row.roleId, isSystemRole: row.isSystemRole,
      createdAt: NOW, expiresAt: row.expiresAt,
    }));
    const rows = await createPendingTeamInvitationsQuery({ database, teamId: fixture.alpha.id, now: NOW });
    expect(rows.toSorted(byId)).toEqual(expected.toSorted(byId));
    const result = await createApplicationTeamService().getTeamMemberManagementData(fixture.alpha.id);
    expect(result.pendingInvitations.toSorted(byId)).toEqual(expected.map((row) => ({ ...row, isSystemRole: true, roleName: null })).toSorted(byId));
  }

  // Perturb only this runner's disposable ordinary index, then restore even if an assertion fails.
  let degraded: Awaited<ReturnType<typeof observe>>;
  await env.D1_DB.prepare(`DROP INDEX ${indexName}`).run();
  try {
    degraded = await observe(buildQuery());
    expect(ids(degraded.rows)).toEqual(expectedIds.toSorted());
    expect(degraded.plan.some((detail) => detail.includes(indexName))).toBe(false);
    expect(degraded.rowsRead).toBeGreaterThan(maxRowsRead);
    expect(() => expectReadBudget({ observation: degraded, maxRowsRead })).toThrow();
  } finally {
    await env.D1_DB.prepare(`CREATE INDEX ${indexName} ON team_invitation (${scopeColumn}, acceptedAt, expiresAt)`).run();
  }
  const restored = await observe(buildQuery());
  expectReadBudget({ observation: restored, maxRowsRead });
  expect(restored.plan.some((detail) => detail.startsWith("SEARCH ") && detail.includes(indexName))).toBe(true);
  expect(ids(restored.rows)).toEqual(expectedIds.toSorted());
  console.info("governance-query-invitations evidence", JSON.stringify({
    kind, statement: buildQuery().toSQL(), targetRows: expectedIds.length,
    noiseKinds: ["other-team/email live", "same-team expired", "same-email accepted"],
    observations, maxRowsRead, degraded: { rowsRead: degraded.rowsRead, plan: degraded.plan }, restoredRowsRead: restored.rowsRead,
  }));
});

async function createFixture() {
  const database = getDB();
  const suffix = crypto.randomUUID();
  const [recipient, otherRecipient, inviter, secondInviter] = (await database.insert(userTable).values([
    { email: `recipient-${suffix}@example.com`, firstName: "Recipient" },
    { email: `other-recipient-${suffix}@example.com`, firstName: "Other recipient" },
    { email: `inviter-${suffix}@example.com`, firstName: "First inviter" },
    { email: `second-inviter-${suffix}@example.com`, firstName: "Second inviter" },
  ]).returning()).map((user) => {
    if (user.email === null) {
      throw new Error("Invitation fixture users must have email addresses");
    }
    return { ...user, email: user.email };
  });
  const teams: (typeof teamTable.$inferSelect)[] = [];
  for (const name of ["alpha", "beta", "expired", "boundary", "noise"]) {
    const [team] = await database.insert(teamTable).values({ name, slug: `${name}-${suffix}` }).returning();
    teams.push(team);
  }
  const [alpha, beta, expiredTeam, boundaryTeam, noiseTeam] = teams;
  const base = { roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: 1, invitedBy: inviter.id, expiresAt: new Date(NOW.getTime() + 120_000) };
  const entries = [
    { ...base, teamId: alpha.id, email: recipient.email, expiresAt: new Date(NOW.getTime() + 60_000) },
    { ...base, teamId: beta.id, email: recipient.email, invitedBy: secondInviter.id },
    { ...base, teamId: alpha.id, email: otherRecipient.email },
    { ...base, teamId: beta.id, email: otherRecipient.email, expiresAt: NOW },
    { ...base, teamId: expiredTeam.id, email: recipient.email, expiresAt: new Date(NOW.getTime() - 1_000) },
    { ...base, teamId: boundaryTeam.id, email: recipient.email, expiresAt: NOW },
    { ...base, teamId: alpha.id, email: recipient.email, acceptedAt: new Date(NOW.getTime() - 1_000) },
    { ...base, teamId: alpha.id, email: `expired-${suffix}@example.com`, expiresAt: new Date(NOW.getTime() - 1_000) },
    { ...base, teamId: alpha.id, email: `boundary-${suffix}@example.com`, expiresAt: NOW },
  ];
  const invitations: (typeof teamInvitationTable.$inferSelect)[] = [];
  for (const batch of chunk({ items: entries, size: INSERT_BATCH_SIZE })) {
    invitations.push(...await database.insert(teamInvitationTable).values(batch.map((entry) => ({ ...entry, token: crypto.randomUUID() }))).returning());
  }
  const [early, late, other] = invitations;
  return { suffix, recipient, otherRecipient, inviter, secondInviter, alpha, beta, noiseTeam, early, late, other };
}

async function addNoise({ fixture, from, to }: { fixture: Awaited<ReturnType<typeof createFixture>>; from: number; to: number }) {
  const database = getDB();
  const entries = Array.from({ length: to - from }, (_, offset) => offset + from).flatMap((index) => {
    const base = { roleId: SYSTEM_ROLES_ENUM.GUEST, invitedBy: fixture.inviter.id, expiresAt: new Date(NOW.getTime() + 120_000) };
    return [
      { ...base, teamId: fixture.noiseTeam.id, email: `unrelated-${index}-${fixture.suffix}@example.com` },
      { ...base, teamId: fixture.alpha.id, email: `expired-${index}-${fixture.suffix}@example.com`, expiresAt: new Date(NOW.getTime() - 1_000) },
      { ...base, teamId: fixture.beta.id, email: fixture.recipient.email, acceptedAt: new Date(NOW.getTime() - 1_000) },
    ];
  });
  for (const batch of chunk({ items: entries, size: INSERT_BATCH_SIZE })) {
    await database.insert(teamInvitationTable).values(batch.map((entry) => ({ ...entry, token: crypto.randomUUID() })));
  }
}

async function observe(query: { toSQL(): { sql: string; params: unknown[] } }) {
  const statement = query.toSQL();
  const result = await env.D1_DB.prepare(statement.sql).bind(...statement.params).all<{ id: string }>();
  // Cached EXPLAIN text can survive index DDL in local D1. A diagnostic-only comment forces
  // preparation for this observation; the measured target SQL and both sets of binds stay intact.
  const plan = await env.D1_DB.prepare(`EXPLAIN QUERY PLAN ${statement.sql}\n-- observation ${crypto.randomUUID()}`).bind(...statement.params).all<{ detail: string }>();
  return { rows: result.results, rowsRead: result.meta.rows_read, rowsWritten: result.meta.rows_written, plan: plan.results.map((row) => row.detail) };
}

function expectReadBudget({ observation, maxRowsRead }: { observation: Awaited<ReturnType<typeof observe>>; maxRowsRead: number }) {
  expect(observation.rowsRead).toBeGreaterThan(0);
  expect(observation.rowsRead).toBeLessThanOrEqual(maxRowsRead);
  expect(observation.rowsWritten).toBe(0);
}

function ids(rows: { id: string }[]) {
  return rows.map((row) => row.id).toSorted();
}

function byId(left: { id: string }, right: { id: string }) {
  return left.id.localeCompare(right.id);
}

function teamSummary(team: typeof teamTable.$inferSelect) {
  return { id: team.id, name: team.name, slug: team.slug, avatarUrl: team.avatarUrl };
}

function userSummary(user: typeof userTable.$inferSelect) {
  return { id: user.id, firstName: user.firstName, lastName: user.lastName, email: user.email, avatar: user.avatar };
}
