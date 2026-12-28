/// <reference types="@cloudflare/vitest-plugin/types" />
import { createApplicationSessionIdentityReader } from "@xsaas/saas-server/composition/identity/session.ts";

/** @aiPurpose Verify credential admission and usage hints against authoritative D1 state and stale KV data. */
// Behavior coverage for the bearer hot path against a real D1 + KV. The invariants under test:
// a malformed token never reaches storage, stale KV cannot authorize without current D1, and the
// three ways a key stops working (revoked, expired, snapshot version bumped) all fail closed.
//
// The auth mock exists for revokeApiKey, which authorizes through requireVerifiedEmail; the
// resolver itself is credential-driven and needs no request-scoped identity.

import { createApplicationApiKeyService } from "@xsaas/saas-server/composition/identity/index.ts";
import { beforeEach, expect, test, vi } from "vitest";

const { authState } = vi.hoisted(() => {
  const authState: { current: unknown } = { current: null };

  return { authState };
});

vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@xsaas/saas-server/composition/identity/current-session.ts")>()),
  requireVerifiedEmail: async () => authState.current,
  getCurrentSession: async () => authState.current,
}));

import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";

import { API_KEY_CACHE_TTL_SECONDS, CURRENT_API_KEY_CACHE_VERSION } from "@xsaas/app/config/constants.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createApiKeyAuthorityRepo } from "@xsaas/saas-server/modules/api-keys/repository/index.ts";
import { apiKeyTable, featureOverrideTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";

import { API_SCOPE_NAMES, TEAM_KEY_SCOPES, isAccountOnlyScope, type ApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { getApiKeyPrincipal, resetApiKeyUsageThrottleForTests } from "@xsaas/saas-server/composition/identity/api-key-principal.ts";
import { deleteApiKeyCache } from "@xsaas/saas-cloudflare/runtime/kv-api-key.ts";
import { purgeUserPrincipalCaches } from "@xsaas/saas-cloudflare/runtime/kv-principal-purge.ts";
import { hashToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";

const db = getDB();
const SCOPE = API_SCOPE_NAMES[0];
// The narrowing this file covers only has a subject while the catalog still has one of each.
const ACCOUNT_ONLY_SCOPE = API_SCOPE_NAMES.find(isAccountOnlyScope);
const TEAM_SCOPE = TEAM_KEY_SCOPES[0];

let seq = 0;
function uid(prefix: string): string {
  seq += 1;
  return `${prefix}_${Date.now().toString(36)}_${seq}`;
}

function sessionFor(userId: string) {
  return {
    id: `sess_${userId}`,
    userId,
    user: { id: userId, email: `${userId}@example.com`, emailVerified: true, emailVerifiedAt: new Date() },
  } as unknown;
}

async function seedUser(): Promise<string> {
  const userId = uid("usr");
  await db.insert(userTable).values({
    id: userId,
    email: `${userId}@example.com`,
    firstName: "Api",
    lastName: "Caller",
    emailVerified: true, emailVerifiedAt: new Date(),
  });
  return userId;
}

// Writes the row directly so a test can control expiry/revocation without going through the
// service's authorization path.
async function seedKey({
  userId,
  expiresAt,
  teamId,
  scopes = [SCOPE],
}: {
  userId: string;
  expiresAt?: Date;
  teamId?: string;
  /** Written straight to D1, so a row the service would refuse today can still be staged here. */
  scopes?: ApiScope[];
}) {
  const generated = await generateApiKey();
  const id = uid("akey");

  await db.insert(apiKeyTable).values({
    id,
    userId,
    name: "resolver",
    keyHash: generated.hash,
    keyPrefix: generated.prefix,
    last4: generated.last4,
    scopes,
    expiresAt,
    teamId,
  });

  return { id, ...generated };
}

async function seedTeam(): Promise<string> {
  const teamId = uid("team");
  await db.insert(teamTable).values({ id: teamId, name: "Resolver Team", slug: uid("resolver") });

  return teamId;
}

function readSnapshot(keyHash: string) {
  return env.KV_STORE.get(`apikey:${keyHash}`);
}

async function cacheLegacyPrincipal(key: { secret: string; hash: string }): Promise<void> {
  const principal = await getApiKeyPrincipal({ secret: key.secret, identity: createApplicationSessionIdentityReader() });
  await env.KV_STORE.put(`apikey:${key.hash}`, JSON.stringify({
    ...principal, version: CURRENT_API_KEY_CACHE_VERSION, expiresAt: null, lastUsedAt: null,
    teamId: principal?.audience.type === "team" ? principal.audience.teamId : null,
  }), { expirationTtl: API_KEY_CACHE_TTL_SECONDS });
}

beforeEach(async () => {
  authState.current = null;
  await db.delete(featureOverrideTable).where(eq(featureOverrideTable.key, "apiKeys"));
  await db.insert(featureOverrideTable).values({
    key: "apiKeys", overrideValue: true, revision: 1,
    updatedAt: new Date().toISOString(), updatedByUserId: "resolver-fixture",
  });
});

test("a malformed token is rejected without any storage lookup", async () => {
  const kvGet = vi.spyOn(env.KV_STORE, "get");

  expect(await getApiKeyPrincipal({ secret: "garbage", identity: createApplicationSessionIdentityReader() })).toBeNull();
  expect(await getApiKeyPrincipal({ secret: "", identity: createApplicationSessionIdentityReader() })).toBeNull();

  expect(kvGet).not.toHaveBeenCalled();
  kvGet.mockRestore();
});

test("a well-formed but unknown key resolves to null", async () => {
  const { secret } = await generateApiKey();

  expect(await getApiKeyPrincipal({ secret: secret, identity: createApplicationSessionIdentityReader() })).toBeNull();
});

test("a principal is read from D1 without writing an authorization snapshot", async () => {
  const userId = await seedUser();
  const key = await seedKey({ userId });

  expect(await readSnapshot(key.hash)).toBeNull();

  const principal = await getApiKeyPrincipal({ secret: key.secret, identity: createApplicationSessionIdentityReader() });

  expect(principal).toMatchObject({
    kind: "api-key",
    userId,
    keyId: key.id,
    scopes: [SCOPE],
  });
  expect(principal?.user.id).toBe(userId);

  expect(await readSnapshot(key.hash)).toBeNull();
});

// The stored `teamId` is the key's audience, and it has to survive the cache: a snapshot that
// dropped it would silently promote a team key back to an account credential on every cache hit.
test("the key's team becomes the principal's audience, through the cache too", async () => {
  const userId = await seedUser();
  const [teamId, personal] = await Promise.all([seedTeam(), seedKey({ userId })]);
  const teamKey = await seedKey({ userId, teamId });

  expect((await getApiKeyPrincipal({ secret: personal.secret, identity: createApplicationSessionIdentityReader() }))?.audience).toEqual({ type: "personal" });
  expect((await getApiKeyPrincipal({ secret: teamKey.secret, identity: createApplicationSessionIdentityReader() }))?.audience).toEqual({ type: "team", teamId });

  // Repeated resolutions keep the current D1 audience without writing a snapshot.
  expect(await readSnapshot(teamKey.hash)).toBeNull();
  expect((await getApiKeyPrincipal({ secret: teamKey.secret, identity: createApplicationSessionIdentityReader() }))?.audience).toEqual({ type: "team", teamId });
});

// The write paths refuse this combination now, but a key issued before they did still holds the
// row. The principal is where that grant would take effect, so it is narrowed there too — and
// through the snapshot, or the first cache hit would hand the dead scopes back.
test.skipIf(!ACCOUNT_ONLY_SCOPE)(
  "a team key issued with account-only scopes resolves without them",
  async () => {
    const userId = await seedUser();
    const teamId = await seedTeam();
    const legacy = await seedKey({
      userId,
      teamId,
      scopes: [TEAM_SCOPE, ACCOUNT_ONLY_SCOPE!],
    });

    expect((await getApiKeyPrincipal({ secret: legacy.secret, identity: createApplicationSessionIdentityReader() }))?.scopes).toEqual([TEAM_SCOPE]);

    expect(await readSnapshot(legacy.hash)).toBeNull();
    expect((await getApiKeyPrincipal({ secret: legacy.secret, identity: createApplicationSessionIdentityReader() }))?.scopes).toEqual([TEAM_SCOPE]);

    // The same grant on a personal key is untouched, so this narrows by audience, not by scope.
    const personal = await seedKey({ userId, scopes: [TEAM_SCOPE, ACCOUNT_ONLY_SCOPE!] });
    expect((await getApiKeyPrincipal({ secret: personal.secret, identity: createApplicationSessionIdentityReader() }))?.scopes).toEqual([
      TEAM_SCOPE,
      ACCOUNT_ONLY_SCOPE!,
    ]);
  },
);

test("a deleted D1 key cannot be resurrected by KV", async () => {
  const userId = await seedUser();
  const key = await seedKey({ userId });

  await cacheLegacyPrincipal(key);

  // The same secret has no authority after its D1 row is deleted.
  await db.delete(apiKeyTable).where(eq(apiKeyTable.id, key.id));

  const principal = await getApiKeyPrincipal({ secret: key.secret, identity: createApplicationSessionIdentityReader() });
  expect(principal).toBeNull();
});

test("even a current-version stale KV snapshot cannot decide scopes or audience", async () => {
  const userId = await seedUser();
  const key = await seedKey({ userId });

  await env.KV_STORE.put(
    `apikey:${key.hash}`,
    JSON.stringify({
      version: CURRENT_API_KEY_CACHE_VERSION,
      keyId: "akey_stale",
      userId: "usr_stale",
      teamId: "team_stale",
      scopes: [...API_SCOPE_NAMES],
      user: { id: "usr_stale" },
      teams: [],
      expiresAt: null,
      lastUsedAt: null,
    }),
    { expirationTtl: API_KEY_CACHE_TTL_SECONDS },
  );

  const principal = await getApiKeyPrincipal({ secret: key.secret, identity: createApplicationSessionIdentityReader() });

  expect(principal).toMatchObject({ kind: "api-key", keyId: key.id });
  expect(principal?.userId).toBe(userId);
  expect(principal?.scopes).toEqual([SCOPE]);
  expect(principal?.audience).toEqual({ type: "personal" });
  expect(await readSnapshot(key.hash)).not.toBeNull();
});

test("revoking a key kills access immediately using current D1 state", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const created = await createApplicationApiKeyService().createApiKey({ name: "resolver", scopes: [SCOPE] });

  expect(await getApiKeyPrincipal({ secret: created.secret, identity: createApplicationSessionIdentityReader() })).not.toBeNull();
  const keyHash = await hashToken(created.secret);
  expect(await readSnapshot(keyHash)).toBeNull();

  await createApplicationApiKeyService().revokeApiKey({ keyId: created.key.id });

  expect(await readSnapshot(keyHash)).toBeNull();
  expect(await getApiKeyPrincipal({ secret: created.secret, identity: createApplicationSessionIdentityReader() })).toBeNull();
});

// Scope replacement is authoritative on the next authentication, independent of KV cleanup.
test("re-scoping applies the current D1 grant at once", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const created = await createApplicationApiKeyService().createApiKey({ name: "resolver", scopes: [...API_SCOPE_NAMES] });

  expect((await getApiKeyPrincipal({ secret: created.secret, identity: createApplicationSessionIdentityReader() }))?.scopes).toEqual([...API_SCOPE_NAMES]);
  const keyHash = await hashToken(created.secret);
  expect(await readSnapshot(keyHash)).toBeNull();

  await createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [SCOPE] });

  expect(await readSnapshot(keyHash)).toBeNull();
  expect((await getApiKeyPrincipal({ secret: created.secret, identity: createApplicationSessionIdentityReader() }))?.scopes).toEqual([SCOPE]);
});

test("an expired key is rejected even though its row still exists", async () => {
  const userId = await seedUser();
  const key = await seedKey({ userId, expiresAt: new Date(Date.now() - 60_000) });

  expect(await getApiKeyPrincipal({ secret: key.secret, identity: createApplicationSessionIdentityReader() })).toBeNull();
  expect(await readSnapshot(key.hash)).toBeNull();
});

test.each([
  { label: "before expiry", offset: -1_000, admitted: true },
  { label: "at expiry", offset: 0, admitted: false },
  { label: "after expiry", offset: 1_000, admitted: false },
])("AK-A06 authorizes only before the expiry instant: $label", async ({ offset, admitted }) => {
  const userId = await seedUser();
  // D1 timestamp fields have second precision; all three samples stay on exact second boundaries.
  const expiresAt = new Date(Math.floor((Date.now() + 60_000) / 1_000) * 1_000);
  const key = await seedKey({ userId, expiresAt });
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date(expiresAt.getTime() + offset));
    const principal = await getApiKeyPrincipal({ secret: key.secret, identity: createApplicationSessionIdentityReader() });
    if (admitted) {
      expect(principal).toMatchObject({ keyId: key.id, userId });
    } else {
      expect(principal).toBeNull();
    }
    const stored = await db.query.apiKeyTable.findFirst({ where: { id: key.id } });
    expect(stored).toMatchObject({ expiresAt, revokedAt: null, scopes: [SCOPE] });
    expect(await readSnapshot(key.hash)).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

test("a direct D1 revocation stops authorization even with a stale snapshot", async () => {
  const userId = await seedUser();
  const key = await seedKey({ userId });

  await cacheLegacyPrincipal(key);
  await db.update(apiKeyTable).set({ revokedAt: new Date() }).where(eq(apiKeyTable.id, key.id));

  expect(await getApiKeyPrincipal({ secret: key.secret, identity: createApplicationSessionIdentityReader() })).toBeNull();

  await deleteApiKeyCache({ keyHash: key.hash });

  expect(await getApiKeyPrincipal({ secret: key.secret, identity: createApplicationSessionIdentityReader() })).toBeNull();
});

test("purging a user's cache drops every one of their snapshots", async () => {
  const userId = await seedUser();
  const [first, second] = await Promise.all([seedKey({ userId }), seedKey({ userId })]);

  await cacheLegacyPrincipal(first);
  await cacheLegacyPrincipal(second);

  expect(await readSnapshot(first.hash)).not.toBeNull();
  expect(await readSnapshot(second.hash)).not.toBeNull();

  await purgeUserPrincipalCaches({ userId, apiKeys: createApiKeyAuthorityRepo({ db }) });

  expect(await readSnapshot(first.hash)).toBeNull();
  expect(await readSnapshot(second.hash)).toBeNull();
  // The keys themselves are untouched: only the cache was dropped.
  expect(await getApiKeyPrincipal({ secret: first.secret, identity: createApplicationSessionIdentityReader() })).not.toBeNull();
});

test("the last-used stamp is recorded for a freshly resolved key", async () => {
  const userId = await seedUser();
  const key = await seedKey({ userId });

  await getApiKeyPrincipal({ secret: key.secret, identity: createApplicationSessionIdentityReader() });

  const stored = await db.query.apiKeyTable.findFirst({ where: { id: key.id } });
  expect(stored?.lastUsedAt).toBeInstanceOf(Date);
});

test("AK-L05 a rejected usage hint cannot fail admission or change committed credential history", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const created = await createApplicationApiKeyService().createApiKey({ name: "usage hint failure", scopes: [SCOPE] });
  const [before, events] = await Promise.all([
    db.query.apiKeyTable.findFirst({ where: { id: created.key.id } }),
    db.query.apiKeyEventTable.findMany({ where: { keyId: created.key.id } }),
  ]);
  expect(events).toHaveLength(1);
  resetApiKeyUsageThrottleForTests();

  await db.$client.prepare(`CREATE TRIGGER reject_api_key_usage_hint BEFORE UPDATE OF lastUsedAt ON api_key
    BEGIN SELECT RAISE(ABORT, 'usage hint unavailable'); END`).run();
  try {
    // Prove the fault is armed independently of the resolver's background scheduling.
    await expect(db.update(apiKeyTable).set({ lastUsedAt: new Date() }).where(eq(apiKeyTable.id, created.key.id))).rejects.toThrow();

    expect(await getApiKeyPrincipal({ secret: created.secret, identity: createApplicationSessionIdentityReader() })).toMatchObject({ keyId: created.key.id, userId, scopes: [SCOPE] });
    expect(await db.query.apiKeyTable.findFirst({ where: { id: created.key.id } })).toEqual(before);
    expect(await db.query.apiKeyEventTable.findMany({ where: { keyId: created.key.id } })).toEqual(events);
    expect(await getApiKeyPrincipal({ secret: created.secret, identity: createApplicationSessionIdentityReader() })).toMatchObject({ keyId: created.key.id, userId });
  } finally {
    await db.$client.prepare("DROP TRIGGER reject_api_key_usage_hint").run();
  }
});

test("AK-A05 a current owner ban refuses a surviving key despite its cached principal", async () => {
  const aliceId = await seedUser();
  const bobId = await seedUser();
  const alice = await seedKey({ userId: aliceId });
  const bob = await seedKey({ userId: bobId });
  await cacheLegacyPrincipal(alice);
  expect(await getApiKeyPrincipal({ secret: bob.secret, identity: createApplicationSessionIdentityReader() })).toMatchObject({ keyId: bob.id, userId: bobId });
  const [keysBefore, eventsBefore] = await Promise.all([
    db.query.apiKeyTable.findMany({ where: { id: { in: [alice.id, bob.id] } } }),
    db.query.apiKeyEventTable.findMany({ where: { userId: { in: [aliceId, bobId] } } }),
  ]);

  await db.update(userTable).set({ bannedAt: new Date() }).where(eq(userTable.id, aliceId));

  expect(await readSnapshot(alice.hash)).not.toBeNull();
  expect(await getApiKeyPrincipal({ secret: alice.secret, identity: createApplicationSessionIdentityReader() })).toBeNull();
  expect(await getApiKeyPrincipal({ secret: bob.secret, identity: createApplicationSessionIdentityReader() })).toMatchObject({ keyId: bob.id, userId: bobId });
  expect(await db.query.apiKeyTable.findMany({ where: { id: { in: [alice.id, bob.id] } } })).toEqual(keysBefore);
  expect(await db.query.apiKeyEventTable.findMany({ where: { userId: { in: [aliceId, bobId] } } })).toEqual(eventsBefore);
});

