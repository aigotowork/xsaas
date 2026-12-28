/// <reference types="@cloudflare/vitest-plugin/types" />
/** @aiPurpose Count real native D1 calls and retain identity authority across invocation boundaries. */
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { headersContextFromRequest, runWithDetachedDynamicUsage, runWithHeadersContext } from "vinext/shims/headers";
import { bindRequestContext, createRequestContext, runWithRequestContext } from "vinext/shims/unified-request-context";
import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { TEAM_PERMISSIONS, SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB, getReadReplicaDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { authSessionTable, teamMembershipTable, teamRoleTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { createApplicationPersonalWorkspaceService } from "@xsaas/saas-server/composition/teams/workspaces.ts";
import { getCurrentSession, getSessionFromRequestCookies, requireAdmin, requireVerifiedEmail } from "@xsaas/saas-vinext/utils/auth.ts";
import { runWithFrameworkRequest } from "@xsaas/saas-vinext/utils/request-transport.ts";
import { getActiveTeamMembership } from "@xsaas/saas-server/composition/teams/membership.ts";
import { runWithRequestReadScope } from "@xsaas/saas-cloudflare/runtime/request-read-scope.ts";
import { createNativeSession } from "./helpers/session-probe";

// Activity is independent background work; all auth, membership and provisioning I/O remains real.
vi.mock("@xsaas/saas-server/composition/identity/user-activity.ts", () => ({ touchUserLastActiveAt: () => undefined }));

test("native get-session performs one joined read and preserves native no-store and signature validation", async () => {
  const fixture = await account();
  const calls = observeD1();
  try {
    const response = await nativeSession(fixture.cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ user: { id: fixture.user.id }, session: { id: fixture.session.id } });
    expect(calls.executions).toHaveLength(1);
    expect(calls.executions[0].query).toContain("auth_session");
    expect(calls.executions[0].query).toContain("user");
    const tampered = `${fixture.cookie.slice(0, -1)}!`;
    expect(await (await nativeSession(tampered)).json()).toBeNull();
    expect(calls.executions).toHaveLength(1);
  } finally {
    calls.restore();
  }
});

test("detached Vinext probe and render share one identity projection and primary D1 session", async () => {
  const fixture = await account();
  const calls = observeD1();
  try {
    await pageRead({ cookie: fixture.cookie, run: async () => {
      const db = getDB();
      const replica = getReadReplicaDB();
      expect(replica).not.toBe(db);
      const probe = await runWithDetachedDynamicUsage(async () => {
        expect(getDB()).toBe(db);
        expect(getReadReplicaDB()).toBe(replica);
        return getCurrentSession();
      });
      const [layout, page] = await Promise.all([getCurrentSession(), getCurrentSession()]);
      expect(layout).toBe(probe.result);
      expect(page).toBe(layout);
      expect(page).toMatchObject({ userId: fixture.user.id, selectedTeam: fixture.workspace?.id });
      expect(calls.executions).toHaveLength(3);
      expect(calls.constraints).toEqual(["first-primary", "first-unconstrained"]);
    } });
    // A subsequent invocation independently consults current D1, even for the same cookie.
    await pageRead({ cookie: fixture.cookie, run: getCurrentSession });
    expect(calls.executions).toHaveLength(6);
  } finally {
    calls.restore();
  }
});

test("overlapping users and different cookies in one scope never share identity", async () => {
  const first = await account();
  const second = await account();
  const calls = observeD1();
  try {
    const identities = await Promise.all([first, second].map((fixture) => pageRead({ cookie: fixture.cookie, run: getCurrentSession })));
    expect(identities.map((identity) => identity?.userId)).toEqual([first.user.id, second.user.id]);
    expect(calls.executions).toHaveLength(6);
    await runWithRequestReadScope({ method: "GET", run: async () => {
      const left = await getSessionFromRequestCookies(cookieRequest(first.cookie));
      const right = await getSessionFromRequestCookies(cookieRequest(second.cookie));
      expect(left?.userId).toBe(first.user.id);
      expect(right?.userId).toBe(second.user.id);
    } });
    expect(calls.executions).toHaveLength(12);
  } finally {
    calls.restore();
  }
});

test("Vinext streaming continuations retain the invocation after the handler returns", async () => {
  const fixture = await account();
  const calls = observeD1();
  try {
    const response = await pageRead({ cookie: fixture.cookie, run: async () => {
      await runWithDetachedDynamicUsage(getCurrentSession);
      const render = bindRequestContext(async () => (await getCurrentSession())?.userId ?? "");
      return new Response(new ReadableStream({ async pull(controller) {
        controller.enqueue(new TextEncoder().encode(await render()));
        controller.close();
      } }));
    } });
    expect(await response.text()).toBe(fixture.user.id);
    expect(calls.executions).toHaveLength(3);
  } finally {
    calls.restore();
  }
});

test.each(["revoked", "expired", "banned"])("a later invocation refuses a %s identity and cleans native sessions", async (state) => {
  const fixture = await account();
  expect(await pageRead({ cookie: fixture.cookie, run: getCurrentSession })).toMatchObject({ userId: fixture.user.id });
  const db = getDB();
  if (state === "banned") {
    await createNativeSession(fixture.user.id);
  }
  if (state === "revoked") {
    await db.delete(authSessionTable).where(eq(authSessionTable.id, fixture.session.id));
  } else if (state === "expired") {
    await db.update(authSessionTable).set({ expiresAt: new Date(Date.now() - 60_000) }).where(eq(authSessionTable.id, fixture.session.id));
  } else {
    await db.update(userTable).set({ bannedAt: new Date() }).where(eq(userTable.id, fixture.user.id));
  }
  const calls = observeD1();
  try {
    expect(await pageRead({ cookie: fixture.cookie, run: getCurrentSession })).toBeNull();
    // Native deletion hooks read the rows they delete, in addition to the joined authority read.
    expect(calls.executions).toHaveLength(state === "revoked" ? 1 : 3);
    expect(calls.executions.filter((call) => /^delete\b/i.test(call.query))).toHaveLength(state === "revoked" ? 0 : 1);
  } finally {
    calls.restore();
  }
  expect(await db.query.authSessionTable.findMany({ where: { userId: fixture.user.id } })).toHaveLength(0);
});

test("POST Action guards see a role write and session revocation without stale render memoization", async () => {
  const fixture = await account();
  const db = getDB();
  await db.update(userTable).set({ role: ROLES_ENUM.ADMIN }).where(eq(userTable.id, fixture.user.id));
  await runWithRequestReadScope({ method: "POST", run: () => runWithFrameworkRequest({ method: "POST", run: () => runWithHeadersContext(headersContextFromRequest(cookieRequest(fixture.cookie)), async () => {
    expect(await requireAdmin()).toMatchObject({ userId: fixture.user.id });
    expect(await requireVerifiedEmail()).toMatchObject({ userId: fixture.user.id });
    await db.update(userTable).set({ role: ROLES_ENUM.USER }).where(eq(userTable.id, fixture.user.id));
    expect(await requireAdmin({ doNotThrowError: true })).toBeNull();
    await db.update(userTable).set({ emailVerified: false, emailVerifiedAt: null }).where(eq(userTable.id, fixture.user.id));
    expect(await requireVerifiedEmail({ doNotThrowError: true })).toBeNull();
    await db.delete(authSessionTable).where(eq(authSessionTable.id, fixture.session.id));
    expect(await getCurrentSession()).toBeNull();
  }) }) });
});

test("custom roles add one query and cannot grant another tenant's permissions", async () => {
  const fixture = await account();
  const db = getDB();
  const [own, other] = await db.insert(teamTable).values([
    { name: "Role owner", slug: crypto.randomUUID() }, { name: "Foreign role reference", slug: crypto.randomUUID() },
  ]).returning();
  const [role] = await db.insert(teamRoleTable).values({ teamId: own.id, name: "Reader", permissions: [TEAM_PERMISSIONS.ACCESS_DASHBOARD] }).returning();
  await db.insert(teamMembershipTable).values([own, other].map((team) => ({
    userId: fixture.user.id, teamId: team.id, roleId: role.id, isSystemRole: 0, isActive: 1, expiresAt: null,
  })));
  const calls = observeD1();
  try {
    const identity = await pageRead({ cookie: fixture.cookie, run: getCurrentSession });
    expect(identity?.teams?.find((team) => team.id === own.id)?.permissions).toContain(TEAM_PERMISSIONS.ACCESS_DASHBOARD);
    expect(identity?.teams?.find((team) => team.id === other.id)?.permissions).toEqual([]);
    expect(calls.executions).toHaveLength(4);
  } finally {
    calls.restore();
  }
});

test("readonly membership is deduplicated while a POST sees role edits and revocation", async () => {
  const fixture = await account();
  const db = getDB();
  const [team] = await db.insert(teamTable).values({ name: "Live authority", slug: crypto.randomUUID() }).returning();
  const [role] = await db.insert(teamRoleTable).values({ teamId: team.id, name: "Reader", permissions: [TEAM_PERMISSIONS.ACCESS_DASHBOARD] }).returning();
  await db.insert(teamMembershipTable).values({ userId: fixture.user.id, teamId: team.id, roleId: role.id, isSystemRole: 0, isActive: 1, expiresAt: null });
  const target = { teamId: team.id, userId: fixture.user.id };
  const calls = observeD1();
  try {
    await runWithRequestReadScope({ method: "GET", run: async () => {
      const first = await getActiveTeamMembership(target);
      expect(await getActiveTeamMembership(target)).toBe(first);
      expect(calls.executions).toHaveLength(2);
      await runWithRequestReadScope({ method: "POST", run: async () => {
        expect((await getActiveTeamMembership(target))?.permissions).toContain(TEAM_PERMISSIONS.ACCESS_DASHBOARD);
        await db.update(teamRoleTable).set({ permissions: [] }).where(eq(teamRoleTable.id, role.id));
        expect((await getActiveTeamMembership(target))?.permissions).toEqual([]);
        await db.update(teamMembershipTable).set({ isActive: 0 }).where(eq(teamMembershipTable.teamId, team.id));
        expect(await getActiveTeamMembership(target)).toBeNull();
      } });
    } });
  } finally {
    calls.restore();
  }
  await runWithRequestReadScope({ method: "GET", run: async () => {
    expect(await getActiveTeamMembership(target)).toBeNull();
  } });
});

test("first hydration provisions in one batch and malformed permanent ownership still fails closed", async () => {
  const fixture = await account({ provision: false });
  const calls = observeD1();
  try {
    const identity = await pageRead({ cookie: fixture.cookie, run: getCurrentSession });
    expect(identity?.teams).toMatchObject([{ kind: "personal", role: { id: SYSTEM_ROLES_ENUM.OWNER } }]);
    expect(calls.executions).toHaveLength(5);
    expect(calls.executions.filter((call) => call.method === "batch")).toHaveLength(1);
  } finally {
    calls.restore();
  }
  await getDB().update(teamMembershipTable).set({ expiresAt: new Date(Date.now() + 60_000) }).where(eq(teamMembershipTable.userId, fixture.user.id));
  await expect(pageRead({ cookie: fixture.cookie, run: getCurrentSession })).rejects.toThrow("permanent owner membership");
  expect(await getDB().query.teamTable.findMany({ where: { personalOwnerId: fixture.user.id } })).toHaveLength(1);
});

test("native renewal still updates an old valid session after one authoritative read", async () => {
  const fixture = await account();
  const expiresAt = new Date(Date.now() + 60_000);
  await getDB().update(authSessionTable).set({ expiresAt }).where(eq(authSessionTable.id, fixture.session.id));
  const calls = observeD1();
  try {
    const response = await nativeSession(fixture.cookie);
    expect(response.status).toBe(200);
    const body = await response.json() as { session: { expiresAt: string } };
    expect(new Date(body.session.expiresAt).getTime()).toBeGreaterThan(expiresAt.getTime());
    expect(calls.executions).toHaveLength(2);
    expect(calls.executions.filter((call) => /^select\b/i.test(call.query))).toHaveLength(1);
  } finally {
    calls.restore();
  }
});

async function account({ provision = true }: { provision?: boolean } = {}) {
  const [user] = await getDB().insert(userTable).values({ email: `${crypto.randomUUID()}@example.com`,
    emailVerified: true, emailVerifiedAt: new Date(), bannedAt: null }).returning();
  const native = await createNativeSession(user.id);
  const workspace = provision ? await createApplicationPersonalWorkspaceService().ensurePersonalWorkspace({ userId: user.id }) : null;
  return { user, ...native, workspace };
}

function pageRead<T>({ cookie, run }: { cookie: string; run: () => Promise<T> }): Promise<T> {
  return runWithRequestReadScope({ method: "GET", run: () => runWithRequestContext(createRequestContext(), () =>
    runWithFrameworkRequest({ method: "GET", run: () => runWithHeadersContext(headersContextFromRequest(cookieRequest(cookie)), run) })) });
}

function cookieRequest(cookie: string): Request {
  return new Request(SITE_URL, { headers: { cookie } });
}

function nativeSession(cookie: string): Promise<Response> {
  return createApplicationAuth().handler(new Request(new URL("/api/auth/get-session", SITE_URL), { headers: { cookie } }));
}

function observeD1() {
  const executions: { method: string; query: string }[] = [];
  const constraints: (D1SessionConstraint | string | undefined)[] = [];
  const restores: (() => void)[] = [];
  const original = env.D1_DB.withSession.bind(env.D1_DB);
  const sessions = vi.spyOn(env.D1_DB, "withSession").mockImplementation((constraint) => {
    constraints.push(constraint);
    const session = original(constraint);
    const prepare = session.prepare.bind(session);
    const prepared = vi.spyOn(session, "prepare").mockImplementation((query) => observeStatement({ statement: prepare(query), query }));
    const batch = session.batch.bind(session);
    const batches = vi.spyOn(session, "batch").mockImplementation(<T>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> => {
      executions.push({ method: "batch", query: "" });
      return batch<T>(statements);
    });
    restores.push(() => { prepared.mockRestore(); batches.mockRestore(); });
    return session;
  });
  return { executions, constraints, restore() {
    sessions.mockRestore();
    for (const restore of restores) {
      restore();
    }
  } };

  function observeStatement({ statement, query }: { statement: D1PreparedStatement; query: string }): D1PreparedStatement {
    const bind = statement.bind.bind(statement);
    const raw = statement.raw.bind(statement);
    const all = statement.all.bind(statement);
    const first = statement.first.bind(statement);
    const run = statement.run.bind(statement);
    const spies = [
      vi.spyOn(statement, "bind").mockImplementation((...values) => observeStatement({ statement: bind(...values), query })),
      vi.spyOn(statement, "raw").mockImplementation(readRaw),
      vi.spyOn(statement, "all").mockImplementation(<T>() => {
        executions.push({ method: "all", query });
        return all<T>();
      }),
      vi.spyOn(statement, "first").mockImplementation(<T>(column?: string) => {
        executions.push({ method: "first", query });
        return column === undefined ? first<T>() : first<T>(column);
      }),
      vi.spyOn(statement, "run").mockImplementation(<T>() => {
        executions.push({ method: "run", query });
        return run<T>();
      }),
    ];
    restores.push(() => {
      for (const spy of spies) {
        spy.mockRestore();
      }
    });
    return statement;

    function readRaw<T = unknown[]>(options: { columnNames: true }): Promise<[string[], ...T[]]>;
    function readRaw<T = unknown[]>(options?: { columnNames?: false }): Promise<T[]>;
    function readRaw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[] | [string[], ...T[]]> {
      executions.push({ method: "raw", query });
      return options?.columnNames ? raw<T>({ columnNames: true }) : raw<T>();
    }
  }
}
