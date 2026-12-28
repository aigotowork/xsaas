/// <reference types="@cloudflare/vitest-plugin/types" />

/** @aiPurpose Contract-derived API Key lifecycle refusals, durable history and post-commit failures against real D1. */
import { createApplicationAccountBanAdministration, createApplicationApiKeyMaintenance } from "@xsaas/saas-server/composition/identity/index.ts";
import { env } from "cloudflare:workers";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { asc, eq, inArray } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";

// OAuth grant cleanup belongs to the provider suite; credential and account writes stay real.
vi.mock("@xsaas/saas-server/composition/identity/oauth.ts", () => ({ createApplicationOAuthService: () => ({
  listConnectedAppsForUser: async () => [], revokeConnectedAppForUser: async () => undefined,
  revokeAllOAuthGrantsForUser: async () => 0, revokeInternalOAuthGrantsForUser: async () => 0,
}) }));

import { createPublicApplication } from "@xsaas/saas-server/composition/public.ts";
const { api: apiApp } = createPublicApplication();
import { createAdminApplication } from "@xsaas/saas-server/composition/admin.ts";
import { ROLES_ENUM, type UserRole } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { ADMIN_API_BASE_PATH, API_KEY_CACHE_TTL_SECONDS, API_KEY_MAX_EXPIRY_DAYS, API_KEY_NAME_MAX_LENGTH, API_V1_BASE_PATH, CURRENT_API_KEY_CACHE_VERSION, MAX_API_KEYS_PER_TEAM, MAX_API_KEYS_PER_USER } from "@xsaas/app/config/constants.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyEventTable, apiKeyTable, featureOverrideTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";


import { ADMIN_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import { API_SCOPE_NAMES, TEAM_KEY_SCOPES, isAccountOnlyScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { createdApiKeySchema } from "@xsaas/saas-server/modules/api/schemas/api-keys.schema.ts";
import { credentialSchema } from "@xsaas/saas-server/modules/api/schemas/credential.schema.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { hashToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";

const { api: adminApiApp } = createAdminApplication();

const db = getDB();
const ORIGIN = "https://example.com";
const SCOPE = API_SCOPE_NAMES[0];
const TEAM_SCOPE = TEAM_KEY_SCOPES[0];
const ACCOUNT_ONLY_SCOPE = API_SCOPE_NAMES.find(isAccountOnlyScope);
const OUTSIDE_CALLER_SCOPE = API_SCOPE_NAMES.find((scope) => scope !== SCOPE && scope !== "api-keys:write");

beforeEach(async () => {
  await db.delete(featureOverrideTable).where(eq(featureOverrideTable.key, "apiKeys"));
  await db.insert(featureOverrideTable).values({
    key: "apiKeys", overrideValue: true, revision: 1,
    updatedAt: new Date().toISOString(), updatedByUserId: "lifecycle-fixture",
  });
});

test.each([
  { label: "blank name", body: { name: "   ", scopes: [SCOPE] } },
  { label: "oversized name", body: { name: "x".repeat(API_KEY_NAME_MAX_LENGTH + 1), scopes: [SCOPE] } },
  { label: "empty scopes", body: { name: "invalid", scopes: [] } },
  { label: "unknown scope", body: { name: "invalid", scopes: ["unknown:read"] } },
  { label: "wildcard scope", body: { name: "invalid", scopes: ["*:read"] } },
  { label: "zero expiry", body: { name: "invalid", scopes: [SCOPE], expiresInDays: 0 } },
  { label: "oversized expiry", body: { name: "invalid", scopes: [SCOPE], expiresInDays: API_KEY_MAX_EXPIRY_DAYS + 1 } },
  { label: "fractional expiry", body: { name: "invalid", scopes: [SCOPE], expiresInDays: 1.5 } },
])("AK-C02 invalid creation writes no key or event: $label", async ({ body }) => {
  const user = await seedUser();
  const manager = await seedKey({ userId: user.id });
  const before = await readCredentialState([user.id]);

  const response = await call({ path: "/api-keys", method: "POST", secret: manager.secret, body });

  expect(response.status).toBe(400);
  expect(await readCredentialState([user.id])).toEqual(before);
});

test.each(["account", "team"] as const)("AK-C03 existing excess %s keys are preserved when creation is refused", async (audience) => {
  const user = await seedUser();
  const manager = await seedKey({ userId: user.id });
  const teamId = audience === "team" ? await seedTeam({ userId: user.id }) : undefined;
  const limit = audience === "team" ? MAX_API_KEYS_PER_TEAM : MAX_API_KEYS_PER_USER;
  const existing = await createKey({ manager: manager.secret, teamId, scopes: [teamId ? TEAM_SCOPE : SCOPE] });
  expect((await call({ path: "/credential", secret: existing.secret })).status).toBe(200);
  // One issued key has real history; the account manager also occupies an account slot.
  const occupied = audience === "team" ? 1 : 2;
  for (let index = occupied; index < limit + 1; index += 1) {
    await seedKey({ userId: user.id, teamId, scopes: [teamId ? TEAM_SCOPE : SCOPE] });
  }
  const before = await readCredentialState([user.id]);
  expect(before.keys.filter((key) => key.teamId === (teamId ?? null))).toHaveLength(limit + 1);

  const response = await call({
    path: "/api-keys", method: "POST", secret: manager.secret,
    body: { name: "over capacity", teamId, scopes: [teamId ? TEAM_SCOPE : SCOPE] },
  });

  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({ code: "PRECONDITION_FAILED" });
  expect(await readCredentialState([user.id])).toEqual(before);
  expect((await call({ path: "/credential", secret: existing.secret })).status).toBe(200);
  expect(await readCredentialState([user.id])).toEqual(before);
});

test.skipIf(!ACCOUNT_ONLY_SCOPE || !TEAM_SCOPE)("AK-C05 hand-written account-only team grants leave keys and events unchanged", async () => {
  const user = await seedUser();
  const teamId = await seedTeam({ userId: user.id });
  const manager = await seedKey({ userId: user.id });
  const target = await createKey({ manager: manager.secret, teamId, scopes: [TEAM_SCOPE] });
  const before = await readCredentialState([user.id]);

  for (const request of [
    { path: "/api-keys", method: "POST", body: { name: "invalid audience", teamId, scopes: [TEAM_SCOPE, ACCOUNT_ONLY_SCOPE!] } },
    { path: `/api-keys/${target.key.id}`, method: "PATCH", body: { scopes: [ACCOUNT_ONLY_SCOPE!] } },
  ]) {
    const response = await call({ ...request, secret: manager.secret });
    expect(response.status).toBe(400);
    expect(await readCredentialState([user.id])).toEqual(before);
  }
});

test("AK-C05 team management refusals preserve every key and event after each request", async () => {
  const owner = await seedUser();
  const member = await seedUser();
  const teamId = await seedTeam({ userId: owner.id });
  await db.insert(teamMembershipTable).values({
    teamId, userId: member.id, roleId: SYSTEM_ROLES_ENUM.MEMBER,
    isSystemRole: 1, isActive: 1, joinedAt: new Date(),
  });
  const ownerManager = await seedKey({ userId: owner.id });
  const memberManager = await seedKey({ userId: member.id });
  const target = await createKey({ manager: ownerManager.secret, teamId, scopes: [TEAM_SCOPE] });
  const before = await readCredentialState([owner.id, member.id]);

  for (const request of [
    { path: "/api-keys", method: "POST", body: { name: "forbidden", teamId, scopes: [TEAM_SCOPE] } },
    { path: `/api-keys?teamId=${teamId}`, method: "GET" },
    { path: `/api-keys/${target.key.id}`, method: "PATCH", body: { scopes: [...TEAM_KEY_SCOPES] } },
    { path: `/api-keys/${target.key.id}`, method: "DELETE" },
  ]) {
    const response = await call({ ...request, secret: memberManager.secret });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "FORBIDDEN" });
    expect(await readCredentialState([owner.id, member.id])).toEqual(before);
  }
});

test("AK-C07 an explicit grant stays exact while other catalog resources exist", async () => {
  const user = await seedUser();
  const manager = await seedKey({ userId: user.id });
  const created = await createKey({ manager: manager.secret, scopes: ["profile:read"] });
  const before = await readCredentialState([user.id]);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await call({ path: "/credential", secret: created.secret });
    expect(response.status).toBe(200);
    const credential = credentialSchema.parse(await response.json());
    expect(credential.scopes).toEqual(["profile:read"]);
    expect(credential.scopes).not.toContain("profile:write");
    expect(credential.scopes).not.toContain("teams:read");
    expect((await call({ path: "/teams", secret: created.secret })).status).toBe(403);
    expect((await call({ path: "/me", method: "PATCH", secret: created.secret, body: {} })).status).toBe(403);
  }
  const after = await readCredentialState([user.id]);
  expect(after.keys.find((key) => key.id === created.key.id)?.scopes).toEqual(["profile:read"]);
  expect(after.events).toEqual(before.events);
});

test("AK-L02 foreign edits and revocations hide existence and preserve every credential and event", async () => {
  const alice = await seedUser();
  const bob = await seedUser();
  const aliceManager = await seedKey({ userId: alice.id });
  const bobManager = await seedKey({ userId: bob.id });
  const target = await createKey({ manager: aliceManager.secret, scopes: [SCOPE] });
  await createKey({ manager: bobManager.secret, scopes: [SCOPE] });
  const before = await readCredentialState([alice.id, bob.id]);

  for (const method of ["PATCH", "DELETE"]) {
    const response = await call({
      path: `/api-keys/${target.key.id}`, method, secret: bobManager.secret,
      body: method === "PATCH" ? { scopes: [...API_SCOPE_NAMES] } : undefined,
    });
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "NOT_FOUND" });
    expect(await readCredentialState([alice.id, bob.id])).toEqual(before);
  }
});

test("AK-L02 editing a revoked key adds no event and changes no surviving key", async () => {
  const user = await seedUser();
  const manager = await seedKey({ userId: user.id });
  const target = await createKey({ manager: manager.secret, scopes: [SCOPE] });
  expect((await call({ path: `/api-keys/${target.key.id}`, method: "DELETE", secret: manager.secret })).status).toBe(200);
  const before = await readCredentialState([user.id]);

  const response = await call({
    path: `/api-keys/${target.key.id}`, method: "PATCH", secret: manager.secret, body: { scopes: [...API_SCOPE_NAMES] },
  });

  expect(response.status).toBe(404);
  expect(await response.json()).toMatchObject({ code: "NOT_FOUND" });
  expect(await readCredentialState([user.id])).toEqual(before);
});

test.skipIf(!OUTSIDE_CALLER_SCOPE)("AK-L02 scope escalation beyond the caller leaves every credential and event unchanged", async () => {
  const user = await seedUser();
  const manager = await seedKey({ userId: user.id });
  const restricted = await seedKey({ userId: user.id, scopes: ["api-keys:write", SCOPE] });
  const target = await createKey({ manager: manager.secret, scopes: [SCOPE] });
  const before = await readCredentialState([user.id]);

  const response = await call({
    path: `/api-keys/${target.key.id}`, method: "PATCH", secret: restricted.secret,
    body: { scopes: [OUTSIDE_CALLER_SCOPE!] },
  });

  expect(response.status).toBe(403);
  expect(await response.json()).toMatchObject({ code: "FORBIDDEN" });
  expect(await readCredentialState([user.id])).toEqual(before);
});

test("AK-A05 banning an admitted owner rejects their old secret and preserves another user's credential", async () => {
  const alice = await seedUser();
  const bob = await seedUser();
  const aliceManager = await seedKey({ userId: alice.id });
  const bobManager = await seedKey({ userId: bob.id });
  const target = await createKey({ manager: aliceManager.secret, scopes: [SCOPE] });
  expect((await call({ path: "/credential", secret: target.secret })).status).toBe(200);
  await cacheLegacyCredential(target.secret);
  const bobBefore = await readCredentialState([bob.id]);
  const historyBefore = (await readCredentialState([alice.id])).events;

  await createApplicationAccountBanAdministration().banUser({ userId: alice.id, internalReason: "Lifecycle scenario", sendEmail: false, actorUserId: null });

  expect((await call({ path: "/credential", secret: target.secret })).status).toBe(401);
  expect((await call({ path: "/credential", secret: aliceManager.secret })).status).toBe(401);
  expect((await call({ path: "/credential", secret: bobManager.secret })).status).toBe(200);
  expect(await readCredentialState([bob.id])).toEqual(bobBefore);
  const aliceAfter = await readCredentialState([alice.id]);
  expect(aliceAfter.keys).toEqual([]);
  expect(aliceAfter.events).toEqual(expect.arrayContaining(historyBefore));
  expect(JSON.stringify(aliceAfter.events)).not.toContain(target.secret);
});

test("AK-A05 D1 refuses owner deletion while keys exist and preserves both users' access and history", async () => {
  const alice = await seedUser();
  const bob = await seedUser();
  const manager = await seedKey({ userId: alice.id });
  const bobManager = await seedKey({ userId: bob.id });
  const target = await createKey({ manager: manager.secret, scopes: [SCOPE] });
  expect((await call({ path: "/credential", secret: target.secret })).status).toBe(200);
  const before = await readCredentialState([alice.id, bob.id]);
  const usersBefore = await db.select().from(userTable).where(inArray(userTable.id, [alice.id, bob.id])).orderBy(asc(userTable.id));

  await expect(db.delete(userTable).where(eq(userTable.id, alice.id))).rejects.toThrow();

  expect(await db.select().from(userTable).where(inArray(userTable.id, [alice.id, bob.id])).orderBy(asc(userTable.id))).toEqual(usersBefore);
  expect(await readCredentialState([alice.id, bob.id])).toEqual(before);
  expect((await call({ path: "/credential", secret: target.secret })).status).toBe(200);
  expect((await call({ path: "/credential", secret: bobManager.secret })).status).toBe(200);
  expect(await readCredentialState([alice.id, bob.id])).toEqual(before);
});

test.each(["user", "team"] as const)("AK-A05 AK-L06 %s deletion keeps immutable history and rejects the removed key", async (subject) => {
  const user = await seedUser();
  const other = await seedUser();
  const manager = await seedKey({ userId: user.id });
  const otherManager = await seedKey({ userId: other.id });
  const teamId = subject === "team" ? await seedTeam({ userId: user.id }) : undefined;
  const otherTeamId = teamId ? await seedTeam({ userId: other.id }) : undefined;
  const otherTeamKey = otherTeamId ? await seedKey({ userId: other.id, teamId: otherTeamId, scopes: [...TEAM_KEY_SCOPES] }) : undefined;
  const initialScopes = teamId ? [...TEAM_KEY_SCOPES] : [...API_SCOPE_NAMES];
  const finalScopes = [teamId ? TEAM_SCOPE : SCOPE];
  const target = await createKey({ manager: manager.secret, teamId, scopes: initialScopes });
  expect((await call({
    path: `/api-keys/${target.key.id}`, method: "PATCH", secret: manager.secret, body: { scopes: finalScopes },
  })).status).toBe(200);
  expect((await call({ path: "/credential", secret: target.secret })).status).toBe(200);
  await cacheLegacyCredential(target.secret);
  const reason = "Retire lifecycle fixture";
  await createApplicationApiKeyMaintenance().deleteApiKeysByIds({
    ids: [target.key.id], actor: { actorKind: "admin", actorId: other.id, reason },
  });
  const history = (await readCredentialState([user.id])).events;
  expect(history).toHaveLength(3);
  expect(history.find((event) => event.event === "created")).toMatchObject({
    userId: user.id, teamId: teamId ?? null, actorKind: "api-key", actorId: manager.key.id,
    beforeScopes: null, afterScopes: initialScopes,
  });
  expect(history.find((event) => event.event === "scopes-updated")).toMatchObject({ beforeScopes: initialScopes, afterScopes: finalScopes });
  expect(history.find((event) => event.event === "revoked")).toMatchObject({
    actorKind: "admin", actorId: other.id, reason, beforeScopes: finalScopes, afterScopes: null,
  });
  const otherBefore = await readCredentialState([other.id]);

  // There is no deletion operation in the current public contract; exercise its retained D1 state.
  if (teamId) {
    await db.delete(teamMembershipTable).where(eq(teamMembershipTable.teamId, teamId));
    await db.delete(teamTable).where(eq(teamTable.id, teamId));
    expect(await db.query.teamTable.findFirst({ where: { id: teamId } })).toBeUndefined();
  } else {
    await createApplicationApiKeyMaintenance().deleteApiKeysByIds({ ids: [manager.key.id] });
    await db.delete(userTable).where(eq(userTable.id, user.id));
    expect(await db.query.userTable.findFirst({ where: { id: user.id } })).toBeUndefined();
  }

  expect((await call({ path: "/credential", secret: target.secret })).status).toBe(401);
  expect((await call({ path: "/credential", secret: otherManager.secret })).status).toBe(200);
  if (teamId && otherTeamId && otherTeamKey) {
    expect((await call({ path: `/teams/${teamId}`, secret: target.secret })).status).toBe(401);
    expect((await call({ path: `/teams/${otherTeamId}`, secret: otherTeamKey.secret })).status).toBe(200);
  }
  expect(await readCredentialState([other.id])).toEqual(otherBefore);
  const retained = await db.select().from(apiKeyEventTable).where(eq(apiKeyEventTable.keyId, target.key.id)).orderBy(asc(apiKeyEventTable.id));
  expect(retained).toEqual(history);
  for (const event of retained) {
    expect(event).toMatchObject({
      userId: user.id, teamId: teamId ?? null, keyName: target.key.name,
      keyPrefix: target.key.keyPrefix, last4: target.key.last4,
    });
    expect(event).not.toHaveProperty("secret");
    expect(event).not.toHaveProperty("keyHash");
  }
  expect(JSON.stringify(retained)).not.toContain(target.secret);
});

test("AK-A05 a cached internal credential cannot survive its owner's admin role removal", async () => {
  const admin = await seedUser({ role: ROLES_ENUM.ADMIN });
  const other = await seedUser({ role: ROLES_ENUM.ADMIN });
  const internal = await seedKey({ userId: admin.id, scopes: [...ADMIN_SCOPE_NAMES] });
  const otherInternal = await seedKey({ userId: other.id, scopes: [...ADMIN_SCOPE_NAMES] });
  const path = `${ADMIN_API_BASE_PATH}/users/${admin.id}`;
  expect((await call({ path, secret: internal.secret, admin: true })).status).toBe(200);
  await cacheLegacyCredential(internal.secret);
  const before = await readCredentialState([admin.id, other.id]);

  await db.update(userTable).set({ role: ROLES_ENUM.USER }).where(eq(userTable.id, admin.id));

  expect((await call({ path, secret: internal.secret, admin: true })).status).toBe(403);
  expect((await call({ path, secret: otherInternal.secret, admin: true })).status).toBe(200);
  expect(await readCredentialState([admin.id, other.id])).toEqual(before);
});

test("AK-L05 cache cleanup failure preserves successful create, update and revoke facts", async () => {
  const user = await seedUser();
  const manager = await seedKey({ userId: user.id });
  const removeCache = vi.spyOn(env.KV_STORE, "delete").mockRejectedValue(new Error("KV cleanup unavailable"));
  try {
    const target = await createKey({ manager: manager.secret, scopes: [...API_SCOPE_NAMES] });
    const created = await readCredentialState([user.id]);
    expect(created.events).toHaveLength(1);
    expect(created.keys.find((key) => key.id === target.key.id)?.keyHash).toBeTruthy();
    expect(JSON.stringify(created)).not.toContain(target.secret);

    const updated = await call({
      path: `/api-keys/${target.key.id}`, method: "PATCH", secret: manager.secret, body: { scopes: [SCOPE] },
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ id: target.key.id, scopes: [SCOPE] });
    expect(removeCache).toHaveBeenCalled();
    const purgesAfterUpdate = removeCache.mock.calls.length;
    const afterUpdate = await readCredentialState([user.id]);
    expect(afterUpdate.keys.find((key) => key.id === target.key.id)?.scopes).toEqual([SCOPE]);
    expect(afterUpdate.events).toHaveLength(2);

    const revoked = await call({ path: `/api-keys/${target.key.id}`, method: "DELETE", secret: manager.secret });
    expect(revoked.status).toBe(200);
    expect(await revoked.json()).toEqual({ success: true });
    expect(removeCache.mock.calls.length).toBeGreaterThan(purgesAfterUpdate);
    const afterRevoke = await readCredentialState([user.id]);
    expect(afterRevoke.keys.map((key) => key.id)).toEqual([manager.key.id]);
    expect(afterRevoke.events.map((event) => event.event).sort()).toEqual(["created", "revoked", "scopes-updated"]);
    expect((await call({ path: "/credential", secret: target.secret })).status).toBe(401);
  } finally {
    removeCache.mockRestore();
  }
});

async function seedUser({ role = ROLES_ENUM.USER }: { role?: UserRole } = {}) {
  const [user] = await db.insert(userTable).values({
    email: `${crypto.randomUUID()}@example.com`, emailVerified: true, emailVerifiedAt: new Date(), role,
  }).returning();
  return user;
}

async function seedKey({ userId, teamId, scopes = [...API_SCOPE_NAMES] }: { userId: string; teamId?: string; scopes?: string[] }) {
  const generated = await generateApiKey();
  const [key] = await db.insert(apiKeyTable).values({
    userId, teamId, name: "lifecycle fixture", scopes,
    keyHash: generated.hash, keyPrefix: generated.prefix, last4: generated.last4,
    lastUsedAt: new Date(),
  }).returning();
  return { key, secret: generated.secret };
}

async function seedTeam({ userId }: { userId: string }) {
  const [team] = await db.insert(teamTable).values({ name: "Lifecycle team", slug: crypto.randomUUID() }).returning();
  await db.insert(teamMembershipTable).values({
    teamId: team.id, userId, roleId: SYSTEM_ROLES_ENUM.OWNER,
    isSystemRole: 1, isActive: 1, joinedAt: new Date(),
  });
  return team.id;
}

async function call({ path, secret, method = "GET", body, admin = false }: {
  path: string; secret: string; method?: string; body?: unknown; admin?: boolean;
}) {
  const context = createExecutionContext();
  const response = await (admin ? adminApiApp : apiApp).fetch(new Request(`${ORIGIN}${admin ? "" : API_V1_BASE_PATH}${path}`, {
    method,
    headers: { authorization: `Bearer ${secret}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env, context);
  await waitOnExecutionContext(context);
  return response;
}

async function createKey({ manager, scopes, teamId }: { manager: string; scopes: string[]; teamId?: string }) {
  const response = await call({
    path: "/api-keys", method: "POST", secret: manager,
    body: { name: "lifecycle key", scopes, teamId },
  });
  expect(response.status).toBe(201);
  return createdApiKeySchema.parse(await response.json());
}

async function readCredentialState(userIds: string[]) {
  const [keys, events] = await Promise.all([
    db.select().from(apiKeyTable).where(inArray(apiKeyTable.userId, userIds)).orderBy(asc(apiKeyTable.id)),
    db.select().from(apiKeyEventTable).where(inArray(apiKeyEventTable.userId, userIds)).orderBy(asc(apiKeyEventTable.id)),
  ]);
  return { keys, events };
}

async function cacheLegacyCredential(secret: string) {
  const keyHash = await hashToken(secret);
  const key = await db.query.apiKeyTable.findFirst({ where: { keyHash } });
  if (!key) {
    throw new Error("Missing lifecycle fixture key");
  }
  await env.KV_STORE.put(`apikey:${keyHash}`, JSON.stringify({
    version: CURRENT_API_KEY_CACHE_VERSION,
    kind: "api-key", keyId: key.id, userId: key.userId, teamId: key.teamId, scopes: key.scopes,
    user: { id: key.userId, role: ROLES_ENUM.ADMIN, bannedAt: null }, teams: [], expiresAt: null, lastUsedAt: null,
  }), { expirationTtl: API_KEY_CACHE_TTL_SECONDS });
}


