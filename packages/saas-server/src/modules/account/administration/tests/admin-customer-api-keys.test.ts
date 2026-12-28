import type { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/d1";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { relations } from "@xsaas/app/db/schema.ts";
import { API_KEY_AUDIT_REASON_MAX_LENGTH } from "@xsaas/saas-server/modules/api-keys/audit-contracts.ts";
import { API_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { ADMIN_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import type { TeamAdministration } from "@xsaas/saas-server/modules/teams/index.ts";
import { createAdminTeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import { adminCustomerApiKeyQuerySchema, CUSTOMER_KEY_PAGE_MAX, CUSTOMER_KEY_PAGE_SIZE_MAX, revokeCustomerApiKeySchema } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import { createSqliteD1 } from "@xsaas/app/tests/fixtures/sqlite-d1.ts";

const mocks = vi.hoisted(() => ({ cookie: vi.fn(), admin: vi.fn(), live: vi.fn(), remove: vi.fn(), features: vi.fn(), issue: vi.fn(), revokeOwn: vi.fn() }));
vi.mock("server-only", () => ({}));
const { createAdminApiKeyAdministration } = await import("@xsaas/saas-server/modules/account/administration/index.ts");
const { createAdminApiKeyRepo } = await import("@xsaas/saas-server/modules/account/repository/index.ts");
let service: import("@xsaas/saas-server/modules/account/administration/index.ts").AdminApiKeyAdministration;
const { createAdminTeamReader } = await import("@xsaas/saas-server/modules/administration/teams/index.ts");
const resolveRoles = vi.fn<TeamAdministration["createCustomRoleNameResolver"]>();
let teamReader: import("@xsaas/saas-server/modules/administration/teams/index.ts").AdminTeamReader;
let sqlite: DatabaseSync;
let databaseSession: D1DatabaseSession;
const now = 1793577600;

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(now * 1000));
  mocks.cookie.mockResolvedValue({ userId: "staff" });
  mocks.admin.mockResolvedValue({ userId: "staff" });
  mocks.live.mockResolvedValue(true);
  mocks.features.mockResolvedValue({ apiKeys: { enabled: true } });
  const fixture = createSqliteD1({ tables: [] });
  sqlite = fixture.sqlite;
  sqlite.exec(`CREATE TABLE user (id TEXT, email TEXT);
    CREATE TABLE team (id TEXT, name TEXT);
    CREATE TABLE api_key (id TEXT, name TEXT, keyPrefix TEXT, last4 TEXT, userId TEXT, teamId TEXT,
      scopes TEXT, createdAt INTEGER, lastUsedAt INTEGER, expiresAt INTEGER, revokedAt INTEGER,
      keyHash TEXT, secret TEXT);
    CREATE TABLE api_key_event (id TEXT, keyId TEXT, userId TEXT, teamId TEXT, keyName TEXT, keyPrefix TEXT,
      last4 TEXT, keyCreatedAt TEXT, keyExpiresAt TEXT, occurredAt TEXT, event TEXT, actorKind TEXT,
      actorId TEXT, beforeScopes TEXT, afterScopes TEXT, reason TEXT);
    INSERT INTO user VALUES ('owner-a', 'a@example.test'), ('owner-b', 'b@example.test');
    INSERT INTO team VALUES ('team-a', 'Workspace A');`);
  databaseSession = fixture.database.withSession("first-primary");
  vi.spyOn(databaseSession, "prepare");
  const db = drizzle(databaseSession, { relations });
  resolveRoles.mockRejectedValue(new Error("Workspace key listing must not resolve roles"));
  teamReader = createAdminTeamReader({ repo: createAdminTeamRepo({ db }), roles: { createCustomRoleNameResolver: resolveRoles }, now: () => new Date() });
  service = createAdminApiKeyAdministration({
    repo: createAdminApiKeyRepo({ db, now: () => new Date() }),
    access: { requireAdmin: mocks.admin, async requireLiveBrowserAdmin() {
      await mocks.cookie(); const session = await mocks.admin();
      if (!await mocks.live()) { throw new (await import("@xsaas/saas-server/contracts/action-error.ts")).ActionError("FORBIDDEN", "demoted"); }
      return session.userId;
    } },
    keys: { createApiKeyFromInput: vi.fn(), createApiKey: vi.fn(), issueApiKey: mocks.issue, listUserApiKeys: vi.fn(),
      listOwnInternalApiKeys: vi.fn(), listTeamApiKeys: vi.fn(), updateApiKeyScopes: vi.fn(), revokeApiKey: mocks.revokeOwn },
    maintenance: { deleteApiKeysByIds: mocks.remove }, readFeature: async () => (await mocks.features()).apiKeys.enabled, now: () => new Date(),
  });
  for (const key of [
    { id: "a-live", userId: "owner-a", teamId: "team-a", expires: now + 1000, scopes: [API_SCOPE_NAMES[0]] },
    { id: "b-live", userId: "owner-b", teamId: null, expires: null, scopes: [API_SCOPE_NAMES[0]] },
    { id: "c-expired", userId: "owner-a", teamId: "team-a", expires: now, scopes: [API_SCOPE_NAMES[0]] },
    { id: "d-internal", userId: "owner-a", teamId: null, expires: null, scopes: [ADMIN_SCOPE_NAMES[0]] },
    { id: "e-mixed", userId: "owner-a", teamId: null, expires: null, scopes: [API_SCOPE_NAMES[0], ADMIN_SCOPE_NAMES[0]] },
  ]) {
    sqlite.prepare("INSERT INTO api_key VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(key.id, `Name ${key.id}`, "prefix_", "tail", key.userId, key.teamId, JSON.stringify(key.scopes), now - 1000, null, key.expires, null, "hash-canary", "secret-canary");
  }
});

afterEach(() => { sqlite.close(); vi.useRealTimers(); });

test("uses real SQL filters/counts and paginates customer metadata without either secret field", async () => {
  const result = await service.getAdminCustomerApiKeys(adminCustomerApiKeyQuerySchema.parse({ pageSize: 1, page: 2 }));
  expect(result.totalCount).toBe(3);
  expect(result.items.map((key) => key.id)).toEqual(["b-live"]);
  expect(result.items[0]).toMatchObject({ userId: "owner-b", ownerLabel: "b@example.test", status: "active", createdAt: new Date((now - 1000) * 1000) });
  expect(Object.keys(result.items[0]).sort()).toEqual(["rowId", "id", "name", "keyPrefix", "last4", "userId", "ownerLabel", "teamId", "teamLabel", "scopes", "createdAt", "lastUsedAt", "expiresAt", "revokedAt", "status"].sort());
  expect(JSON.stringify(result)).not.toMatch(/hash-canary|secret-canary|keyHash|secret/);
});

test.each([
  [{ userId: "owner-a", teamId: "team-a", status: "active" }, ["a-live"]],
  [{ status: "expired" }, ["c-expired"]],
  [{ query: "workspace a" }, ["c-expired", "a-live"]],
  [{ query: "b@example.test" }, ["b-live"]],
  [{ query: "%" }, []],
])("applies bounded filters %j before pagination", async (filters, ids) => {
  const result = await service.getAdminCustomerApiKeys(adminCustomerApiKeyQuerySchema.parse(filters));
  expect(result.items.map((key) => key.id)).toEqual(ids);
  expect(result.totalCount).toBe(ids.length);
});

test.each(["disabled", "unavailable"])("keeps browser inspection and revoke available when feature is %s", async (state) => {
  if (state === "unavailable") {
    mocks.features.mockRejectedValue(new Error("repo failure"));
  } else {
    mocks.features.mockResolvedValue({ apiKeys: { enabled: false } });
  }
  const result = await service.getAdminCustomerApiKeys(adminCustomerApiKeyQuerySchema.parse({}));
  expect(result.featureState).toBe(state);
  expect(result.items).toHaveLength(3);
  mocks.remove.mockResolvedValue(1);
  await expect(service.revokeCustomerApiKey({ userId: "owner-a", keyId: "a-live", reason: "  Incident response  " })).resolves.toMatchObject({ success: true, teamId: "team-a" });
  expect(mocks.remove).toHaveBeenCalledWith({ ids: ["a-live"], actor: { actorKind: "admin", actorId: "staff", reason: "Incident response" } });
});

test.each(["cookie", "admin", "demoted"] as const)("refuses %s identities before credential I/O", async (identity) => {
  if (identity === "demoted") {
    mocks.live.mockResolvedValue(false);
  } else {
    mocks[identity].mockRejectedValue(new Error("refused"));
  }
  await expect(service.revokeCustomerApiKey({ userId: "owner-a", keyId: "a-live", reason: "Incident" })).rejects.toThrow();
  expect(databaseSession.prepare).not.toHaveBeenCalled();
  expect(mocks.remove).not.toHaveBeenCalled();
});

test("internal key mutations also refuse a demoted administrator before delegating", async () => {
  mocks.live.mockResolvedValue(false);
  await expect(service.createAdminApiKey({ name: "Internal", scopes: [ADMIN_SCOPE_NAMES[0]] })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(service.revokeAdminApiKey({ keyId: "d-internal" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(mocks.issue).not.toHaveBeenCalled();
  expect(mocks.revokeOwn).not.toHaveBeenCalled();
});

test.each([
  { keyId: "missing", userId: "owner-a" },
  { keyId: "a-live", userId: "owner-b" },
  { keyId: "d-internal", userId: "owner-a" },
  { keyId: "e-mixed", userId: "owner-a" },
])("refuses missing, wrong-owner and internal credentials %j", async (target) => {
  await expect(service.revokeCustomerApiKey({ ...target, reason: "Incident" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(mocks.remove).not.toHaveBeenCalled();
});

test("propagates a failed audited revoke rather than returning success", async () => {
  mocks.remove.mockRejectedValue(new Error("batch failed"));
  await expect(service.revokeCustomerApiKey({ userId: "owner-a", keyId: "a-live", reason: "Incident" })).rejects.toThrow("batch failed");
});

test("workspace ledger shares the public customer predicate and offers only revocable live rows", async () => {
  sqlite.prepare("UPDATE api_key SET teamId = ? WHERE id IN (?, ?)").run("team-a", "d-internal", "e-mixed");
  const result = await teamReader.listTeamApiKeys({ teamId: "team-a" });
  expect(result.items.map((key) => key.id)).toEqual(["a-live"]);
  expect(JSON.stringify(result)).not.toMatch(/hash-canary|secret-canary|keyHash|secret/);
  expect(resolveRoles).not.toHaveBeenCalled();
});

test("returns persistent historical snapshots and bounded audit pages after the key is physically deleted", async () => {
  sqlite.prepare("DELETE FROM api_key WHERE id = ?").run("a-live");
  const insert = sqlite.prepare("INSERT INTO api_key_event VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
  const occurredAt = new Date(now * 1000).toISOString();
  for (let index = 0; index < 22; index++) {
    insert.run(`event-${String(index).padStart(2, "0")}`, "a-live", "owner-a", "team-a", "Historical key", "prefix_", "tail",
      new Date((now - 1000) * 1000).toISOString(), null, occurredAt, "revoked", "admin", "staff", JSON.stringify([API_SCOPE_NAMES[0]]), null, "Incident");
  }
  insert.run("internal-event", "d-internal", "owner-a", null, "Internal", "prefix_", "tail", occurredAt, null, occurredAt,
    "revoked", "system", null, JSON.stringify([ADMIN_SCOPE_NAMES[0]]), null, null);
  const result = await service.getAdminCustomerApiKeys(adminCustomerApiKeyQuerySchema.parse({ view: "history", status: "revoked", userId: "owner-a", keyId: "a-live", auditPage: 2, pageSize: 10 }));
  expect(result.totalCount).toBe(22);
  expect(result.items).toHaveLength(10);
  expect(result.items[0]).toMatchObject({ id: "a-live", name: "Historical key", keyPrefix: "prefix_", last4: "tail", createdAt: new Date((now - 1000) * 1000), status: "revoked" });
  expect(result.audit?.events).toHaveLength(2);
  expect(result.audit?.totalCount).toBe(22);
  expect(result.audit?.events[0]).toMatchObject({ actorKind: "admin", actorId: "staff", reason: "Incident" });
  expect(JSON.stringify(result)).not.toMatch(/secret|keyHash|internal-event/);
});

test.each([
  { page: 0 }, { page: 1.5 }, { page: CUSTOMER_KEY_PAGE_MAX + 1 }, { pageSize: CUSTOMER_KEY_PAGE_SIZE_MAX + 1 },
  { pageSize: -1 }, { auditPage: 0 }, { userId: "a".repeat(ID_MAX_LENGTH + 1) }, { query: ["a"] },
  { query: "x".repeat(ID_MAX_LENGTH + 1) }, { view: "keys", status: "revoked" }, { view: "history", status: "active" },
])("rejects invalid or unbounded queries %j", (input) => {
  expect(adminCustomerApiKeyQuerySchema.safeParse(input).success).toBe(false);
});

test.each(["", " \n ", "x".repeat(API_KEY_AUDIT_REASON_MAX_LENGTH + 1)])("rejects missing or oversized reason", async (reason) => {
  await expect(service.revokeCustomerApiKey({ userId: "owner-a", keyId: "a-live", reason })).rejects.toThrow();
  expect(mocks.remove).not.toHaveBeenCalled();
});

test("ignores forged actor and customer scope changes and accepts exactly the reason ceiling", () => {
  const parsed = revokeCustomerApiKeySchema.parse({ userId: "owner-a", keyId: "a-live", reason: "x".repeat(API_KEY_AUDIT_REASON_MAX_LENGTH), actorId: "forged", scopes: [ADMIN_SCOPE_NAMES[0]], restore: true });
  expect(Object.keys(parsed).sort()).toEqual(["keyId", "reason", "userId"]);
});
