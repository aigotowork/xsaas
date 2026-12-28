/** @aiPurpose Exercise injected staff reads against isolated synthetic SQLite databases and clocks. */
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { afterEach, expect, test, vi } from "vitest";
import { DEFAULT_PLAN_ID } from "@xsaas/app/config/constants/plans.ts";
import { relations } from "@xsaas/app/db/schema.ts";
import { ADMIN_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import { API_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import type { RoleBearingMembership, TeamAdministration } from "@xsaas/saas-server/modules/teams/index.ts";
import { createAdminTeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import { createAdminTeamReader } from "../index";

vi.mock("server-only", () => ({}));

const READ_TIME = new Date("2035-01-01T00:00:00.000Z");
const READ_SECOND = READ_TIME.getTime() / 1000;
const databases: DatabaseSync[] = [];

afterEach(() => {
  for (const database of databases.splice(0)) {
    database.close();
  }
});

function fixture({ name = "Workspace", roleName = "Injected role", time = READ_TIME }: { name?: string; roleName?: string; time?: Date } = {}) {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec(`
    CREATE TABLE user (id TEXT, email TEXT, firstName TEXT, lastName TEXT);
    CREATE TABLE team (id TEXT, personalOwnerId TEXT, name TEXT, slug TEXT, description TEXT,
      subscriptionPlanId TEXT, subscriptionStatus TEXT, createdAt INTEGER, billingEmail TEXT,
      stripeCustomerId TEXT, stripeSubscriptionId TEXT);
    CREATE TABLE team_membership (id TEXT, teamId TEXT, userId TEXT, roleId TEXT,
      isSystemRole INTEGER, isActive INTEGER, joinedAt INTEGER, expiresAt INTEGER);
    CREATE TABLE team_invitation (id TEXT, teamId TEXT, email TEXT, roleId TEXT,
      isSystemRole INTEGER, createdAt INTEGER, expiresAt INTEGER, acceptedAt INTEGER);
    CREATE TABLE api_key (id TEXT, userId TEXT, teamId TEXT, name TEXT, keyHash TEXT, secret TEXT,
      keyPrefix TEXT, last4 TEXT, scopes TEXT, createdAt INTEGER, lastUsedAt INTEGER,
      expiresAt INTEGER, revokedAt INTEGER);
    INSERT INTO user VALUES ('owner', 'owner@example.test', 'Owner', 'Name'),
      ('member', 'member@example.test', 'Member', NULL);
    INSERT INTO team VALUES ('workspace', NULL, 'Workspace', 'workspace', NULL,
      NULL, NULL, 100, NULL, NULL, NULL);
    INSERT INTO team_membership VALUES ('owner-membership', 'workspace', 'owner', 'owner', 1, 1, 10, NULL),
      ('member-membership', 'workspace', 'member', 'custom', 0, 1, 20, NULL);
  `);
  sqlite.prepare("UPDATE team SET name = ?").run(name);
  const queries: { statement: string; parameters: unknown[] }[] = [];
  const proxy = drizzle(async (statement, parameters) => {
    queries.push({ statement, parameters });
    const prepared = sqlite.prepare(statement);
    prepared.setReturnArrays(true);
    return { rows: prepared.all(...parameters) };
  }, { relations });
  // The proxy executes the same async SQLite query API; the D1 transport is covered in integration.
  const db = proxy as unknown as Parameters<typeof createAdminTeamRepo>[0]["db"];
  const resolve = vi.fn<TeamAdministration["createCustomRoleNameResolver"]>()
    .mockResolvedValue((membership: RoleBearingMembership) => membership.isSystemRole ? null : roleName);
  const now = vi.fn(() => time);
  const reader = createAdminTeamReader({ repo: createAdminTeamRepo({ db }), roles: { createCustomRoleNameResolver: resolve }, now });
  return { sqlite, queries, resolve, now, reader };
}

test("construction does no I/O and separate readers retain their database, role capability and clock", async () => {
  const early = fixture({ name: "Early", roleName: "Early role", time: new Date("2030-01-01T00:00:00Z") });
  const late = fixture({ name: "Late", roleName: "Late role" });
  for (const graph of [early, late]) {
    graph.sqlite.prepare("UPDATE team_membership SET expiresAt = ? WHERE id = ?")
      .run(new Date("2032-01-01T00:00:00Z").getTime() / 1000, "member-membership");
    expect(graph.queries).toEqual([]);
    expect(graph.resolve).not.toHaveBeenCalled();
    expect(graph.now).not.toHaveBeenCalled();
  }
  const [earlyPage, latePage, earlyMembers, lateMembers] = await Promise.all([
    early.reader.listAdminTeams({ page: 1, pageSize: 10 }),
    late.reader.listAdminTeams({ page: 1, pageSize: 10 }),
    early.reader.listTeamMembers({ teamId: "workspace" }),
    late.reader.listTeamMembers({ teamId: "workspace" }),
  ]);
  expect(earlyPage.teams[0]).toMatchObject({ name: "Early", planId: DEFAULT_PLAN_ID });
  expect(latePage.teams[0]).toMatchObject({ name: "Late", planId: DEFAULT_PLAN_ID });
  expect(earlyMembers.items[1]).toMatchObject({ roleName: "Early role", isActive: true });
  expect(lateMembers.items[1]).toMatchObject({ roleName: "Late role", isActive: false });
  expect(early.resolve).toHaveBeenCalledWith(expect.arrayContaining([
    expect.objectContaining({ teamId: "workspace", roleId: "custom", isSystemRole: false }),
  ]));
  expect(early.now).toHaveBeenCalledTimes(1);
  expect(late.now).toHaveBeenCalledTimes(1);
});

test("empty stored names retain the same fallback in previews, owners and member details", async () => {
  const graph = fixture();
  graph.sqlite.exec("UPDATE user SET firstName = '', lastName = 'Surname' WHERE id = 'owner'; UPDATE user SET firstName = '', lastName = '' WHERE id = 'member'");
  const page = await graph.reader.listAdminTeams({ page: 1, pageSize: 10 });
  const members = await graph.reader.listTeamMembers({ teamId: "workspace" });
  expect(page.teams[0].owners[0].name).toBe("Surname");
  expect(page.teams[0].members.map(({ name }) => name)).toEqual(["Surname", null]);
  expect(members.items.map(({ name }) => name)).toEqual(["Surname", null]);
});

test("staff projections preserve a retired stored plan ID without reinterpreting or rewriting history", async () => {
  const graph = fixture();
  const historicalPlanId = "retired-plan-snapshot";
  graph.sqlite.prepare("UPDATE team SET subscriptionPlanId = ?").run(historicalPlanId);
  const page = await graph.reader.listAdminTeams({ page: 1, pageSize: 10 });
  const header = await graph.reader.getAdminTeamHeader({ teamId: "workspace" });
  expect(page.teams[0].planId).toBe(historicalPlanId);
  expect(header.planId).toBe(historicalPlanId);
  expect(graph.sqlite.prepare("SELECT subscriptionPlanId FROM team").get()).toMatchObject({ subscriptionPlanId: historicalPlanId });
});

test("member-email search deduplicates teams and keeps raw counts and per-team previews", async () => {
  const graph = fixture();
  graph.sqlite.exec("UPDATE team_membership SET isActive = 0");
  const page = await graph.reader.listAdminTeams({ page: 1, pageSize: 10, search: "example.test" });
  expect(page).toMatchObject({ totalCount: 1, totalPages: 1, page: 1, pageSize: 10 });
  expect(page.teams).toHaveLength(1);
  expect(page.teams[0]).toMatchObject({ memberCount: 2, owners: [{ userId: "owner" }] });
  expect(page.teams[0].members.map((member) => member.userId)).toEqual(["owner", "member"]);
  expect(graph.resolve).not.toHaveBeenCalled();
});

test("personal ownership survives a malformed roster and liveness uses the explicit boundary", async () => {
  const graph = fixture();
  graph.sqlite.prepare("UPDATE team_membership SET expiresAt = ? WHERE userId = ?").run(READ_SECOND, "member");
  let members = await graph.reader.listTeamMembers({ teamId: "workspace" });
  expect(members.items.find((member) => member.userId === "member")?.isActive).toBe(false);
  graph.sqlite.exec("UPDATE team SET personalOwnerId = 'owner'; UPDATE team_membership SET roleId = 'custom'");
  graph.sqlite.prepare("UPDATE team_membership SET expiresAt = ?").run(READ_SECOND + 100);
  const header = await graph.reader.getAdminTeamHeader({ teamId: "workspace" });
  members = await graph.reader.listTeamMembers({ teamId: "workspace" });
  expect(header).toMatchObject({ kind: "personal", personalOwnerId: "owner", owners: [{ userId: "owner" }], memberCount: 2 });
  expect(header).not.toHaveProperty("members");
  expect(members.items.every((member) => !member.isActive)).toBe(true);
  await expect(graph.reader.getAdminTeamHeader({ teamId: "missing" })).rejects.toMatchObject({ code: "NOT_FOUND" });
});

test("pending invitations retain the inclusive expiry boundary and delegate role resolution", async () => {
  const graph = fixture();
  const insert = graph.sqlite.prepare("INSERT INTO team_invitation VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  insert.run("boundary", "workspace", "pending@example.test", "custom", 0, 10, READ_SECOND, null);
  insert.run("expired", "workspace", "expired@example.test", "custom", 0, 10, READ_SECOND - 1, null);
  insert.run("accepted", "workspace", "accepted@example.test", "custom", 0, 10, READ_SECOND + 1, READ_SECOND);
  insert.run("other-team", "other", "other@example.test", "custom", 0, 10, READ_SECOND + 1, null);
  const invitations = await graph.reader.listTeamInvitations({ teamId: "workspace" });
  expect(invitations).toMatchObject({ items: [{ id: "boundary", roleName: "Injected role" }], hasMore: false });
  expect(invitations.items).toHaveLength(1);
  expect(graph.resolve).toHaveBeenCalledWith([expect.objectContaining({ teamId: "workspace", isSystemRole: false })]);
  expect(graph.now).toHaveBeenCalledTimes(1);
});

test("workspace key SQL excludes expired, revoked, internal and mixed scopes without returning secrets", async () => {
  const graph = fixture();
  const insert = graph.sqlite.prepare("INSERT INTO api_key VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
  for (const key of [
    { id: "live", expiresAt: READ_SECOND + 1, revokedAt: null, scopes: [API_SCOPE_NAMES[0]] },
    { id: "unbounded", expiresAt: null, revokedAt: null, scopes: [] },
    { id: "expired", expiresAt: READ_SECOND, revokedAt: null, scopes: [] },
    { id: "revoked", expiresAt: null, revokedAt: READ_SECOND - 1, scopes: [] },
    { id: "internal", expiresAt: null, revokedAt: null, scopes: [ADMIN_SCOPE_NAMES[0]] },
    { id: "mixed", expiresAt: null, revokedAt: null, scopes: [API_SCOPE_NAMES[0], ADMIN_SCOPE_NAMES[0]] },
    { id: "unknown", expiresAt: null, revokedAt: null, scopes: ["unknown:scope"] },
  ]) {
    insert.run(key.id, "owner", "workspace", key.id, "hash-canary", "secret-canary", "prefix", "tail",
      JSON.stringify(key.scopes), 10, null, key.expiresAt, key.revokedAt);
  }
  const keys = await graph.reader.listTeamApiKeys({ teamId: "workspace" });
  expect(keys.items.map((key) => key.id).sort()).toEqual(["live", "unbounded"]);
  expect(keys.hasMore).toBe(false);
  expect(JSON.stringify(keys)).not.toMatch(/hash-canary|secret-canary|keyHash|secret/);
  expect(graph.now).toHaveBeenCalledTimes(1);
  expect(graph.resolve).not.toHaveBeenCalled();
});

test.each(["members", "invitations", "keys"] as const)("%s reports truncation only beyond its section cap", async (section) => {
  const graph = fixture();
  const cap = section === "members" ? 500 : 100;
  graph.sqlite.exec("DELETE FROM team_membership");
  function insert(index: number) {
    const id = `row-${String(index).padStart(4, "0")}`;
    if (section === "members") {
      graph.sqlite.prepare("INSERT INTO team_membership VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .run(id, "workspace", "member", "custom", 0, 1, index, null);
    } else if (section === "invitations") {
      graph.sqlite.prepare("INSERT INTO team_invitation VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .run(id, "workspace", `${id}@example.test`, "custom", 0, 10, READ_SECOND + index + 1, null);
    } else {
      graph.sqlite.prepare("INSERT INTO api_key VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(id, "owner", "workspace", id, "hash", "secret", "prefix", "tail", "[]", index, null, null, null);
    }
  }
  const read = section === "members" ? graph.reader.listTeamMembers
    : section === "invitations" ? graph.reader.listTeamInvitations : graph.reader.listTeamApiKeys;
  for (let index = 0; index < cap; index += 1) {
    insert(index);
  }
  const full = await read({ teamId: "workspace" });
  expect(full.items).toHaveLength(cap);
  expect(full.hasMore).toBe(false);
  insert(cap);
  const truncated = await read({ teamId: "workspace" });
  expect(truncated.items).toHaveLength(cap);
  expect(truncated.hasMore).toBe(true);
  expect(truncated.items.map((row) => "membershipId" in row ? row.membershipId : row.id))
    .toEqual(full.items.map((row) => "membershipId" in row ? row.membershipId : row.id));
});

test("role capability failures propagate instead of silently discarding role names", async () => {
  const graph = fixture();
  graph.resolve.mockRejectedValue(new Error("Role store unavailable"));
  await expect(graph.reader.listTeamMembers({ teamId: "workspace" })).rejects.toThrow("Role store unavailable");
  await expect(graph.reader.listTeamInvitations({ teamId: "workspace" })).rejects.toThrow("Role store unavailable");
});
