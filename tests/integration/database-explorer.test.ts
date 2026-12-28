/** @aiPurpose Verify database-explorer results and diagnostics against isolated real D1 fixtures. */
import { env } from "cloudflare:workers";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { expect, test } from "vitest";

import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { featureOverrideChangeTable } from "@xsaas/saas-server/modules/configuration/storage/feature-flags-schema.ts";
import { relations, scheduledJobTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { FEATURE_KEYS } from "@xsaas/app/config/features/contracts.ts";
import type { DatabaseScenarioExecution } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";
import { readObservedSelect } from "@xsaas/saas-server/modules/diagnostics/repository/index.ts";
import { createDatabaseInspectorRepo } from "@xsaas/saas-server/modules/diagnostics/repository/index.ts";
import { createDatabaseInspector } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";
import { createApplicationDatabaseInspector, createApplicationDatabaseDomainReads } from "@xsaas/saas-server/composition/admin/database-inspector.ts";
import { translateMessage } from "@xsaas/i18n/translator.ts";
import { SCHEDULED_JOB_TYPES } from "@xsaas/saas-server/modules/scheduler/jobs.ts";

// Compile the lazy Billing graph during collection so the test deadline measures D1 execution.
await import("@xsaas/saas-server/composition/billing/index.ts");

const clock = { now: () => new Date(), monotonic: () => performance.now(), createId: () => crypto.randomUUID() };

const SCHEDULE_START = Date.UTC(2035, 2, 20, 12);

test("team-member execution returns role-separated D1 rows and same-run metrics plus real index evidence", async () => {
  const db = getDB();
  const run = crypto.randomUUID();
  const teamIds: string[] = [];
  const userIds: string[] = [];
  const membershipIds: string[] = [];

  try {
    const teams = await db.insert(teamTable).values([
      { name: `Explorer ${run}`, slug: `explorer-${run}` },
      { name: `Other ${run}`, slug: `explorer-other-${run}` },
    ]).returning({ id: teamTable.id, name: teamTable.name });
    teamIds.push(...teams.map((team) => team.id));
    const [team, otherTeam] = teams;

    const users = await db.insert(userTable).values([
      { firstName: "Member One", email: `member-one-${run}@example.test` },
      { firstName: "Member Two", email: `member-two-${run}@example.test` },
      { firstName: "Member Three", email: `member-three-${run}@example.test` },
    ]).returning({ id: userTable.id, email: userTable.email });
    userIds.push(...users.map((user) => user.id));
    const [memberOne, memberTwo, memberThree] = users;

    const memberships = await db.insert(teamMembershipTable).values([
      { teamId: team.id, userId: memberOne.id, invitedBy: memberTwo.id, roleId: "member", isActive: 1 },
      { teamId: team.id, userId: memberTwo.id, invitedBy: null, roleId: "member", isActive: 1 },
      { teamId: team.id, userId: memberThree.id, invitedBy: memberOne.id, roleId: "member", isActive: 0 },
      { teamId: otherTeam.id, userId: memberOne.id, invitedBy: null, roleId: "member", isActive: 1 },
    ]).returning({ id: teamMembershipTable.id, teamId: teamMembershipTable.teamId,
      userId: teamMembershipTable.userId, invitedBy: teamMembershipTable.invitedBy,
      roleId: teamMembershipTable.roleId, isActive: teamMembershipTable.isActive });
    membershipIds.push(...memberships.map((membership) => membership.id));

    const directory = await createApplicationDatabaseInspector().list({ locale: "en" });
    const teamScenario = directory.find((scenario) => scenario.id === "team-members");
    expect(teamScenario?.parameters.map((parameter) => parameter.name)).toEqual(["teamId", "limit"]);
    expect(teamScenario?.tables).toEqual(expect.arrayContaining(["team", "team_membership", "user"]));

    const expectedRows = memberships.filter((membership) => membership.teamId === team.id)
      .map((membership) => {
        const member = users.find((user) => user.id === membership.userId);
        const inviter = membership.invitedBy === null ? undefined : users.find((user) => user.id === membership.invitedBy);
        if (!member) {
          throw new Error("The membership fixture must reference a created user.");
        }
        return {
          teamId: team.id,
          teamName: team.name,
          membershipId: membership.id,
          membershipTeamId: membership.teamId,
          membershipUserId: membership.userId,
          membershipInvitedBy: membership.invitedBy,
          isActive: Boolean(membership.isActive),
          roleId: membership.roleId,
          memberUserId: member.id,
          memberEmail: member.email,
          inviterUserId: inviter?.id ?? null,
          inviterEmail: inviter?.email ?? null,
        };
      })
      .sort((left, right) => left.membershipId < right.membershipId ? -1 : left.membershipId > right.membershipId ? 1 : 0);
    expect(expectedRows).toHaveLength(3);
    const before = await readFixtureSnapshot({ teamIds, userIds, membershipIds });

    const counted = createCountingDatabase();
    const execution = await counted.inspector.explore({ id: "team-members", parameters: { teamId: team.id, limit: "3" },
      locale: "en", requestId: run, diagnostics: "metrics-and-plan" });
    expect(execution.run.status).toBe("completed");
    expect(execution.run.failureCode).toBeNull();
    expect(execution.result?.rows).toEqual(expectedRows);
    expect(execution.result?.truncated).toBe(false);
    expect(execution.queryGraph.occurrences.map(({ id, entityId, role }) => [id, entityId, role])).toEqual([
      ["team", "team", "team"],
      ["membership", "team_membership", "membership"],
      ["member-user", "user", "member"],
      ["inviter-user", "user", "inviter"],
    ]);
    expect(execution.queryGraph.joins.map(({ id, type }) => [id, type])).toEqual([
      ["team-memberships", "inner"],
      ["membership-user", "inner"],
      ["membership-inviter", "left"],
    ]);

    const emptyInviterRow = execution.result?.rows.find((row) => row.membershipInvitedBy === null);
    expect(emptyInviterRow).toMatchObject({ inviterUserId: null, inviterEmail: null });
    expect(execution.result?.rows.some((row) => row.isActive === false)).toBe(true);
    expect(execution.result?.rows.every((row) => row.teamId === team.id)).toBe(true);
    const memberAndInviter = execution.graph.nodes.filter((node) => node.identity?.values[0] === memberTwo.id);
    expect(memberAndInviter.map((node) => node.occurrenceId).sort()).toEqual(["inviter-user", "member-user"]);
    expect(execution.graph.nodes.find((node) => node.occurrenceId === "team")?.resultRowIndices).toEqual([0, 1, 2]);
    expect(execution.graph.edges.filter((edge) => edge.role === "membership-inviter")).toHaveLength(2);

    const scenarioStatements = execution.diagnostics.statements.filter((statement) => statement.purpose === "scenario");
    expect(scenarioStatements).toHaveLength(1);
    const [scenarioStatement] = scenarioStatements;
    const targetSqlCalls = countTargetSelects({ calls: counted.calls, tableName: "team_membership" });
    expect(targetSqlCalls).toEqual([scenarioStatement.sql]);
    expect(execution.diagnostics.metricsCoverage).toBe("complete");
    expect(scenarioStatement.counterScope).toBe("last_engine_attempt");
    expect(scenarioStatement.rowsRead).not.toBeNull();
    expect(scenarioStatement.rowsWritten).not.toBeNull();
    expect(scenarioStatement.sqlDurationSource).not.toBe("unavailable");
    expect(scenarioStatement.returnedSqlRows).toBe(3);
    expect(execution.diagnostics.summary.observedStatementCount).toBe(1);
    expect(execution.diagnostics.summary.returnedSqlRows).toBe(3);
    expect(execution.diagnostics.summary.rowsRead).toBe(scenarioStatement.rowsRead);
    expect(execution.diagnostics.summary.sqlDurationMs).toBe(scenarioStatement.sqlDurationMs);
    expect(execution.diagnostics.statements.filter((statement) => statement.purpose === "diagnostic")).toHaveLength(1);
    expect(execution.diagnostics.summary.diagnosticRowsRead).toBe(
      execution.diagnostics.statements.find((statement) => statement.purpose === "diagnostic")?.rowsRead,
    );

    const plan = execution.diagnostics.plans.find((candidate) => candidate.statementId === scenarioStatement.id);
    expect(plan?.raw.length).toBeGreaterThan(0);
    const membershipIndexes = await env.D1_DB.prepare(
      "SELECT name FROM sqlite_schema WHERE type = ? AND tbl_name = ?",
    ).bind("index", "team_membership").all<{ name: string }>();
    const actualIndexNames = membershipIndexes.results.map((index) => index.name);
    const membershipIndexUse = plan?.nodes.find((node) => node.occurrenceId === "membership" && node.mapping === "matched"
      && node.kind === "search" && node.indexName !== null);
    expect(membershipIndexUse).toBeDefined();
    expect(actualIndexNames).toContain(membershipIndexUse?.indexName);

    const limitedCount = createCountingDatabase();
    const limited = await limitedCount.inspector.explore({ id: "team-members", parameters: { teamId: team.id, limit: "2" },
      locale: "en", requestId: `${run}-limited`, diagnostics: "metrics" });
    expect(limited.result?.rows).toEqual(expectedRows.slice(0, 2));
    expect(limited.result?.truncated).toBe(true);
    expect(limited.diagnostics.statements.filter((statement) => statement.purpose === "scenario")).toHaveLength(1);
    expect(limited.diagnostics.statements.find((statement) => statement.purpose === "scenario")?.returnedSqlRows).toBe(3);
    expect(limited.diagnostics.summary.returnedSqlRows).toBe(3);
    expect(countTargetSelects({ calls: limitedCount.calls, tableName: "team_membership" })).toHaveLength(1);

    expect(await readFixtureSnapshot({ teamIds, userIds, membershipIds })).toEqual(before);
  } finally {
    if (membershipIds.length > 0) {
      await db.delete(teamMembershipTable).where(inArray(teamMembershipTable.id, membershipIds));
    }
    if (teamIds.length > 0) {
      await db.delete(teamTable).where(inArray(teamTable.id, teamIds));
    }
    if (userIds.length > 0) {
      await db.delete(userTable).where(inArray(userTable.id, userIds));
    }
  }
}, 15_000);

test("scheduled-job limits keep limit-plus-one probes and Unix-second bindings; uninstrumented legacy reads say unavailable", async () => {
  const db = getDB();
  const dedupePrefix = crypto.randomUUID();
  const jobIds: string[] = [];

  try {
    const jobs = await db.insert(scheduledJobTable).values([0, 1000, 2000].map((offset) => ({
      type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY,
      dedupeKey: `${dedupePrefix}:${offset}`,
      payload: { entryId: `explorer-${offset}` },
      runAt: new Date(SCHEDULE_START + offset),
    }))).returning({ id: scheduledJobTable.id, runAt: scheduledJobTable.runAt });
    jobIds.push(...jobs.map((job) => job.id));

    const counted = createCountingDatabase();
    const execution = await counted.inspector.explore({ id: "scheduled-jobs", parameters: {
      type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY,
      from: new Date(SCHEDULE_START).toISOString(),
      until: new Date(SCHEDULE_START + 2000).toISOString(),
      limit: "1",
    }, locale: "en", requestId: crypto.randomUUID(), diagnostics: "metrics" });
    expect(execution.result?.rows).toHaveLength(1);
    expect(execution.result?.rows[0]).toMatchObject({ id: jobs[0].id, runAt: new Date(SCHEDULE_START).toISOString() });
    expect(execution.result?.truncated).toBe(true);
    const statement = execution.diagnostics.statements.find((candidate) => candidate.purpose === "scenario");
    expect(statement).toBeDefined();
    expect(statement?.parameters).toEqual([
      SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY,
      SCHEDULE_START / 1000,
      (SCHEDULE_START + 2000) / 1000,
      2,
    ]);
    expect(statement?.returnedSqlRows).toBe(2);
    expect(execution.diagnostics.summary.returnedSqlRows).toBe(2);
    expect(countTargetSelects({ calls: counted.calls, tableName: "scheduled_job" })).toEqual([statement?.sql]);

    const workspaceId = crypto.randomUUID();
    const legacyExecutions: DatabaseScenarioExecution[] = await Promise.all([
      createApplicationDatabaseInspector().explore({ id: "billing-balances", parameters: { workspaceId }, locale: "en",
        requestId: crypto.randomUUID(), diagnostics: "metrics" }),
      createApplicationDatabaseInspector().explore({ id: "billing-fulfillments", parameters: { workspaceId }, locale: "en",
        requestId: crypto.randomUUID(), diagnostics: "metrics" }),
      createApplicationDatabaseInspector().explore({ id: "feature-changes", parameters: { key: FEATURE_KEYS[0] }, locale: "en",
        requestId: crypto.randomUUID(), diagnostics: "metrics" }),
    ]);
    for (const legacy of legacyExecutions) {
      expect(legacy.run.status).toBe("completed");
      expect(legacy.result).not.toBeNull();
      expect(legacy.diagnostics.metricsCoverage).toBe("unavailable");
      expect(legacy.diagnostics.statements).toEqual([]);
      expect(legacy.diagnostics.summary.rowsRead).toBeNull();
      expect(legacy.diagnostics.reasons).toContain("AUTHORITATIVE_SERVICE_NOT_INSTRUMENTED");
    }
  } finally {
    if (jobIds.length > 0) {
      await db.delete(scheduledJobTable).where(inArray(scheduledJobTable.id, jobIds));
    }
  }
}, 15_000);

test("observed alias decoding matches native Drizzle JSON, boolean, date, and null decoding", async () => {
  const db = getDB();
  const run = crypto.randomUUID();
  const revision = Date.now();
  const jobIds: string[] = [];

  try {
    const [job] = await db.insert(scheduledJobTable).values({
      type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY,
      dedupeKey: `explorer-codec:${run}`,
      payload: { entryId: run },
      runAt: new Date(SCHEDULE_START),
    }).returning({ id: scheduledJobTable.id });
    jobIds.push(job.id);
    await db.insert(featureOverrideChangeTable).values({
      key: FEATURE_KEYS[0],
      revision,
      previousValue: null,
      value: true,
      reason: "database-explorer-codec-fixture",
      actorId: `explorer-${run}`,
      changedAt: new Date(SCHEDULE_START).toISOString(),
    });

    const where = and(eq(scheduledJobTable.id, job.id), eq(featureOverrideChangeTable.key, FEATURE_KEYS[0]),
      eq(featureOverrideChangeTable.revision, revision));
    const nativeRows = await db.select({ payload: scheduledJobTable.payload, runAt: scheduledJobTable.runAt,
      value: featureOverrideChangeTable.value, previousValue: featureOverrideChangeTable.previousValue })
      .from(scheduledJobTable).innerJoin(featureOverrideChangeTable, sql`1 = 1`).where(where);
    expect(nativeRows).toHaveLength(1);
    expect(nativeRows[0]).toMatchObject({ payload: { entryId: run }, runAt: new Date(SCHEDULE_START), value: true, previousValue: null });

    const counted = createCountingDatabase();
    const columns = {
      payload: scheduledJobTable.payload,
      runAt: scheduledJobTable.runAt,
      value: featureOverrideChangeTable.value,
      previousValue: featureOverrideChangeTable.previousValue,
    };
    const query = counted.database.select({
      payload: sql`${columns.payload}`.mapWith(columns.payload).as("payload"),
      runAt: sql`${columns.runAt}`.mapWith(columns.runAt).as("runAt"),
      value: sql`${columns.value}`.mapWith(columns.value).as("value"),
      previousValue: sql`${columns.previousValue}`.mapWith(columns.previousValue).as("previousValue"),
    }).from(scheduledJobTable).innerJoin(featureOverrideChangeTable, sql`1 = 1`).where(where);
    const observation = { startedAt: performance.now(), statements: [], exceededBudget: false };
    const observed = await readObservedSelect({ database: counted.database.$client, select: { query, columns }, observation, clock,
      source: "integration:database-explorer-codec-parity", occurrenceIds: ["scheduled-job", "feature-change"],
      queryStepId: "codec-parity" });

    expect(observed.rows).toEqual(nativeRows.map((row) => ({ payload: JSON.stringify(row.payload), runAt: row.runAt.toISOString(),
      value: row.value, previousValue: row.previousValue })));
    expect(observation.statements).toHaveLength(1);
    expect(countTargetSelects({ calls: counted.calls, tableName: "scheduled_job" })).toEqual([observed.sql]);
    expect(counted.calls).toHaveLength(1);
  } finally {
    await db.delete(featureOverrideChangeTable).where(and(eq(featureOverrideChangeTable.key, FEATURE_KEYS[0]),
      eq(featureOverrideChangeTable.revision, revision)));
    if (jobIds.length > 0) {
      await db.delete(scheduledJobTable).where(inArray(scheduledJobTable.id, jobIds));
    }
  }
}, 15_000);

function createCountingDatabase() {
  const calls: string[] = [];
  const session = env.D1_DB.withSession("first-primary");
  const countedSession: D1DatabaseSession = {
    prepare(query) {
      calls.push(query);
      return session.prepare(query);
    },
    batch<T = unknown>(statements: D1PreparedStatement[]) {
      return session.batch<T>(statements);
    },
    getBookmark() {
      return session.getBookmark();
    },
  };
  const database = drizzle(countedSession, { relations, logger: false });
  const inspector = createDatabaseInspector({ repo: createDatabaseInspectorRepo({ database, clock }), domains: createApplicationDatabaseDomainReads(), clock,
    translate: async ({ locale }) => (key) => translateMessage({ locale, key: `Client.Admin.DatabaseScenarios.${key}` }) });
  return { database, calls, inspector };
}

function countTargetSelects({ calls, tableName }: { calls: string[]; tableName: string }): string[] {
  return calls.filter((sql) => /^\s*SELECT\b/i.test(sql) && sql.includes(tableName));
}

async function readFixtureSnapshot({ teamIds, userIds, membershipIds }: {
  teamIds: string[];
  userIds: string[];
  membershipIds: string[];
}) {
  const db = getDB();
  const [teams, users, memberships] = await Promise.all([
    db.select({ id: teamTable.id, name: teamTable.name, slug: teamTable.slug })
      .from(teamTable).where(inArray(teamTable.id, teamIds)).orderBy(asc(teamTable.id)),
    db.select({ id: userTable.id, email: userTable.email, firstName: userTable.firstName })
      .from(userTable).where(inArray(userTable.id, userIds)).orderBy(asc(userTable.id)),
    db.select({ id: teamMembershipTable.id, teamId: teamMembershipTable.teamId, userId: teamMembershipTable.userId,
      invitedBy: teamMembershipTable.invitedBy, isActive: teamMembershipTable.isActive })
      .from(teamMembershipTable).where(inArray(teamMembershipTable.id, membershipIds)).orderBy(asc(teamMembershipTable.id)),
  ]);
  return { teams, users, memberships };
}
