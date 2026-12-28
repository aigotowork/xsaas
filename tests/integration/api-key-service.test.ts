/// <reference types="@cloudflare/vitest-plugin/types" />

// Behavior coverage for the API-key service against a real D1: the creation cap is enforced by a
// conditional INSERT (D1 has no transactions), scopes are validated against the shared catalog,
// creation self-authenticates, and revocation is scoped so one user can never touch another's key.
//
// Mocking mirrors team-rename.test.ts: request-scoped identity is injected because
// requireVerifiedEmail reads next/headers cookies that don't exist in the Workers test pool. The
// stub reproduces its two refusals so the service's own guard is under test, not assumed away.

import { beforeEach, expect, test, vi } from "vitest";

const { authState, d1Failure } = vi.hoisted(() => {
  const authState: { current: unknown } = { current: null };

  return {
    authState,
    // How many DELETEs must reject before the real ones run again, so a test can prove what the
    // bulk delete leaves behind when D1 refuses a chunk.
    d1Failure: { deletesToFail: 0 },
  };
});

vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", async (importOriginal) => {
  const { ActionError } = await import("@xsaas/saas-server/contracts/action-error.ts");

  return {
    ...(await importOriginal<typeof import("@xsaas/saas-server/composition/identity/current-session.ts")>()),
    requireVerifiedEmail: async () => {
      const session = authState.current as { user?: { emailVerified?: boolean | null } } | null;

      if (!session) {
        throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
      }

      if (!session.user?.emailVerified) {
        throw new ActionError("FORBIDDEN", { key: "Client.Errors.emailVerificationRequired" });
      }

      return session;
    },
    getCurrentSession: async () => authState.current,
  };
});

// Real D1 unless a test asks for a delete to fail. Forcing that failure is the only way to prove
// what a refused chunk leaves behind, which is what the retention sweep depends on to find it.
vi.mock("@xsaas/saas-cloudflare/database/index.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@xsaas/saas-cloudflare/database/index.ts")>();

  return {
    ...actual,
    getDB: () => {
      const real = actual.getDB();

      if (d1Failure.deletesToFail === 0) {
        return real;
      }

      return new Proxy(real, {
        get(target, property) {
          if (property === "delete" && d1Failure.deletesToFail > 0) {
            d1Failure.deletesToFail -= 1;

            return () => ({
              where: () => ({ returning: () => Promise.reject(new Error("D1 unavailable")) }),
            });
          }

          // oxlint-disable-next-line anti-slop/no-reflect-get -- A Proxy trap forwards to its target by key.
          const value = Reflect.get(target, property) as unknown;

          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    },
  };
});

// The ban preview reaches the OAuth provider for its grant count, which has its own suite.
vi.mock("@xsaas/saas-server/composition/identity/oauth.ts", () => ({ createApplicationOAuthService: () => ({
  listConnectedAppsForUser: async () => [],
  revokeAllOAuthGrantsForUser: async () => 0,
}) }));

import { and, inArray } from "drizzle-orm";

import { MAX_API_KEYS_PER_TEAM, MAX_API_KEYS_PER_USER } from "@xsaas/app/config/constants.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyEventTable, apiKeyTable, featureOverrideTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { createApplicationAccountBanAdministration } from "@xsaas/saas-server/composition/identity/index.ts";
import { createApplicationApiKeyService } from "@xsaas/saas-server/composition/identity/index.ts";
import { createApplicationApiKeyMaintenance } from "@xsaas/saas-server/composition/identity/index.ts";
import { isDeadApiKey } from "@xsaas/saas-server/modules/api-keys/repository/index.ts";
import { runWithPrincipal, type ApiKeyPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { API_SCOPE_NAMES, TEAM_KEY_SCOPES, isAccountOnlyScope, type ApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { looksLikeApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";

const db = getDB();
const SCOPE = API_SCOPE_NAMES[0];
// A fork can shrink the catalog; escalation is only expressible with a second scope to ask for.
const OTHER_SCOPE = API_SCOPE_NAMES.find((scope) => scope !== SCOPE);
// Every team-key test grants this instead of SCOPE: an account-only scope is refused on a team
// key, and these tests are about caps, permissions, and listings rather than about that rule.
const TEAM_SCOPE = TEAM_KEY_SCOPES[0];
// The rule's own subject. Undefined in a fork whose catalog has no account-only scope left.
const ACCOUNT_ONLY_SCOPE = API_SCOPE_NAMES.find(isAccountOnlyScope);

let seq = 0;
function uid(prefix: string): string {
  seq += 1;
  return `${prefix}_${Date.now().toString(36)}_${seq}`;
}

function buildKeyPrincipal({
  userId,
  scopes,
  audience = { type: "personal" },
}: {
  userId: string;
  scopes: ApiScope[];
  audience?: ApiKeyPrincipal["audience"];
}): ApiKeyPrincipal {
  return {
    kind: "api-key",
    userId,
    user: { id: userId } as ApiKeyPrincipal["user"],
    teams: [],
    scopes,
    audience,
    keyId: uid("akey"),
  };
}

function sessionFor(userId: string) {
  return {
    id: `sess_${userId}`,
    userId,
    user: { id: userId, email: `${userId}@example.com`, emailVerified: true, emailVerifiedAt: new Date() },
  } as unknown;
}

function unverifiedSessionFor(userId: string) {
  return {
    id: `sess_${userId}`,
    userId,
    user: { id: userId, email: `${userId}@example.com`, emailVerified: null },
  } as unknown;
}

async function seedUser(): Promise<string> {
  const userId = uid("usr");
  await db.insert(userTable).values({ id: userId, email: `${userId}@example.com`, emailVerified: true, emailVerifiedAt: new Date() });
  return userId;
}

// A team whose owner holds MANAGE_API_KEYS through the system owner role, plus a plain member who
// does not, so the permission gate is exercised against two real memberships.
async function seedTeam() {
  const [ownerId, memberId] = await Promise.all([seedUser(), seedUser()]);
  const teamId = uid("team");

  await db.insert(teamTable).values({ id: teamId, name: "Keys Team", slug: uid("slug") });
  await db.insert(teamMembershipTable).values([
    {
      id: uid("tmem"),
      teamId,
      userId: ownerId,
      roleId: SYSTEM_ROLES_ENUM.OWNER,
      isSystemRole: 1,
      joinedAt: new Date(),
      isActive: 1,
    },
    {
      id: uid("tmem"),
      teamId,
      userId: memberId,
      roleId: SYSTEM_ROLES_ENUM.MEMBER,
      isSystemRole: 1,
      joinedAt: new Date(),
      isActive: 1,
    },
  ]);

  return { teamId, ownerId, memberId };
}

beforeEach(async () => {
  await db.delete(featureOverrideTable);
  authState.current = null;
  d1Failure.deletesToFail = 0;
});

test("a created key returns a usable secret once and stores only its hash", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);

  const created = await createApplicationApiKeyService().createApiKey({ name: "CI", scopes: [SCOPE] });

  expect(looksLikeApiKey(created.secret)).toBe(true);
  expect(created.key.scopes).toEqual([SCOPE]);

  const stored = await db.query.apiKeyTable.findFirst({ where: { id: created.key.id } });
  expect(stored?.keyHash).toBeTruthy();
  expect(stored?.keyHash).not.toBe(created.secret);
  expect(JSON.stringify(stored)).not.toContain(created.secret);
  expect(created.secret.endsWith(stored?.last4 ?? "")).toBe(true);
});

test("duplicate scopes are collapsed and unknown scopes are rejected", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);

  const created = await createApplicationApiKeyService().createApiKey({ name: "CI", scopes: [SCOPE, SCOPE] });
  expect(created.key.scopes).toEqual([SCOPE]);

  await expect(createApplicationApiKeyService().createApiKey({ name: "CI", scopes: ["nope:write"] })).rejects.toMatchObject({
    code: "INPUT_PARSE_ERROR",
  });
  await expect(createApplicationApiKeyService().createApiKey({ name: "CI", scopes: [] })).rejects.toMatchObject({
    code: "INPUT_PARSE_ERROR",
  });
});

test("the per-user cap is enforced and a revoked key frees its slot", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);

  const created = [];
  for (let i = 0; i < MAX_API_KEYS_PER_USER; i++) {
    created.push(await createApplicationApiKeyService().createApiKey({ name: `key-${i}`, scopes: [SCOPE] }));
  }

  await expect(createApplicationApiKeyService().createApiKey({ name: "one too many", scopes: [SCOPE] })).rejects.toMatchObject({
    code: "PRECONDITION_FAILED",
  });

  await createApplicationApiKeyService().revokeApiKey({ keyId: created[0].key.id });

  await expect(createApplicationApiKeyService().createApiKey({ name: "reuses the slot", scopes: [SCOPE] })).resolves.toMatchObject({
    key: { name: "reuses the slot" },
  });
});

test("an expired key does not hold a capacity slot", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const expired = new Date(Date.now() - 60_000);

  for (let i = 0; i < MAX_API_KEYS_PER_USER; i++) {
    await createApplicationApiKeyService().createApiKey({ name: `stale-${i}`, scopes: [SCOPE], expiresAt: expired });
  }

  await expect(createApplicationApiKeyService().createApiKey({ name: "still allowed", scopes: [SCOPE] })).resolves.toBeTruthy();
});

test.each(["account", "team"] as const)("AK-C03 concurrent creation claims only the last %s slot and records only committed keys", async (audience) => {
  const { ownerId, teamId } = await seedTeam();
  authState.current = sessionFor(ownerId);
  const input = audience === "team" ? { teamId, scopes: [TEAM_SCOPE] } : { scopes: [SCOPE] };
  const limit = audience === "team" ? MAX_API_KEYS_PER_TEAM : MAX_API_KEYS_PER_USER;
  for (let index = 0; index < limit - 1; index += 1) {
    await createApplicationApiKeyService().createApiKey({ ...input, name: `occupied-${index}` });
  }

  const outcomes = await Promise.allSettled([
    createApplicationApiKeyService().createApiKey({ ...input, name: "last slot one" }),
    createApplicationApiKeyService().createApiKey({ ...input, name: "last slot two" }),
  ]);

  expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1);
  expect(outcomes.filter((outcome) => outcome.status === "rejected")).toEqual([
    expect.objectContaining({ reason: expect.objectContaining({ code: "PRECONDITION_FAILED" }) }),
  ]);
  const keys = await db.query.apiKeyTable.findMany({ where: { userId: ownerId } });
  expect(keys).toHaveLength(limit);
  expect(keys.every((key) => key.teamId === (audience === "team" ? teamId : null))).toBe(true);
  const events = await db.query.apiKeyEventTable.findMany({ where: { userId: ownerId } });
  expect(events).toHaveLength(limit);
  expect(events.every((event) => event.event === "created")).toBe(true);
  expect(new Set(events.map((event) => event.keyId))).toEqual(new Set(keys.map((key) => key.id)));
});

test("team keys are capped separately from the creator's personal keys", async () => {
  const { teamId, ownerId } = await seedTeam();
  authState.current = sessionFor(ownerId);

  for (let i = 0; i < MAX_API_KEYS_PER_TEAM; i++) {
    await createApplicationApiKeyService().createApiKey({ teamId, name: `team-${i}`, scopes: [TEAM_SCOPE] });
  }

  await expect(
    createApplicationApiKeyService().createApiKey({ teamId, name: "over cap", scopes: [TEAM_SCOPE] }),
  ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });

  // The personal bucket is untouched by the team's usage.
  await expect(createApplicationApiKeyService().createApiKey({ name: "personal", scopes: [SCOPE] })).resolves.toBeTruthy();
});

test("a member without MANAGE_API_KEYS can neither create nor list team keys", async () => {
  const { teamId, ownerId, memberId } = await seedTeam();

  authState.current = sessionFor(ownerId);
  const ownerKey = await createApplicationApiKeyService().createApiKey({ teamId, name: "owned", scopes: [TEAM_SCOPE] });

  authState.current = sessionFor(memberId);
  await expect(createApplicationApiKeyService().createApiKey({ teamId, name: "sneaky", scopes: [TEAM_SCOPE] }))
    .rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(createApplicationApiKeyService().listTeamApiKeys({ teamId })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(createApplicationApiKeyService().revokeApiKey({ keyId: ownerKey.key.id })).rejects.toMatchObject({ code: "FORBIDDEN" });

  const stored = await db.query.apiKeyTable.findFirst({ where: { id: ownerKey.key.id } });
  expect(stored?.revokedAt).toBeNull();
});

test("listings are scoped: personal keys exclude team keys and vice versa", async () => {
  const { teamId, ownerId } = await seedTeam();
  authState.current = sessionFor(ownerId);

  const personal = await createApplicationApiKeyService().createApiKey({ name: "personal", scopes: [SCOPE] });
  const team = await createApplicationApiKeyService().createApiKey({ teamId, name: "team", scopes: [TEAM_SCOPE] });

  const [personalKeys, teamKeys] = await Promise.all([createApplicationApiKeyService().listUserApiKeys(), createApplicationApiKeyService().listTeamApiKeys({ teamId })]);

  expect(personalKeys.map((key) => key.id)).toContain(personal.key.id);
  expect(personalKeys.map((key) => key.id)).not.toContain(team.key.id);
  expect(teamKeys.map((key) => key.id)).toEqual([team.key.id]);
});

test("another user's key can neither be revoked nor listed", async () => {
  const [ownerId, strangerId] = await Promise.all([seedUser(), seedUser()]);

  authState.current = sessionFor(ownerId);
  const created = await createApplicationApiKeyService().createApiKey({ name: "mine", scopes: [SCOPE] });

  authState.current = sessionFor(strangerId);
  await expect(createApplicationApiKeyService().revokeApiKey({ keyId: created.key.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(await createApplicationApiKeyService().listUserApiKeys()).toEqual([]);

  const stored = await db.query.apiKeyTable.findFirst({ where: { id: created.key.id } });
  expect(stored?.revokedAt).toBeNull();
});

// A manual revoke deletes the row rather than stamping it. Nothing ever read a revoked row — every
// listing filters it and `unbanUser` never restores one — so the tombstone only delayed the
// delete. Deleting also costs the old idempotence: with the row gone, a second revoke cannot tell
// "already revoked" from "never existed", and answers the same 404 both mean.
test("revocation deletes the row outright and a repeat revoke is a 404", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);

  const created = await createApplicationApiKeyService().createApiKey({ name: "CI", scopes: [SCOPE] });

  await expect(createApplicationApiKeyService().revokeApiKey({ keyId: created.key.id })).resolves.toEqual({ success: true });

  expect(await db.query.apiKeyTable.findFirst({ where: { id: created.key.id } })).toBeUndefined();
  expect(await createApplicationApiKeyService().listUserApiKeys()).toEqual([]);

  await expect(createApplicationApiKeyService().revokeApiKey({ keyId: created.key.id })).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
});

// Creation policy is the service's, not the transport's: an unauthenticated or unverified caller
// is refused here, so no future write path can mint a key by skipping a route-level check.
test("creation is refused without a verified session, whatever the caller", async () => {
  const userId = await seedUser();

  await expect(createApplicationApiKeyService().createApiKey({ name: "anonymous", scopes: [SCOPE] })).rejects.toMatchObject({
    code: "NOT_AUTHORIZED",
  });

  authState.current = unverifiedSessionFor(userId);
  await expect(createApplicationApiKeyService().createApiKey({ name: "unverified", scopes: [SCOPE] })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });

  expect(await db.query.apiKeyTable.findMany({ where: { userId } })).toEqual([]);
});

// No privilege escalation: a bearer credential can only ever mint a subset of itself, while a
// cookie session (no ALS principal) may still grant the whole catalog.
test.skipIf(!OTHER_SCOPE)("a scoped credential cannot mint scopes it does not hold", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const parent = await createApplicationApiKeyService().createApiKey({ name: "parent", scopes: [SCOPE] });
  const principal = { ...buildKeyPrincipal({ userId, scopes: [SCOPE] }), keyId: parent.key.id };

  await expect(
    runWithPrincipal(principal, () => createApplicationApiKeyService().createApiKey({ name: "escalated", scopes: [OTHER_SCOPE!] })),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });

  await expect(
    runWithPrincipal(principal, () => createApplicationApiKeyService().createApiKey({ name: "subset", scopes: [SCOPE] })),
  ).resolves.toBeTruthy();

  await expect(createApplicationApiKeyService().createApiKey({ name: "cookie", scopes: [OTHER_SCOPE!] })).resolves.toBeTruthy();

  const names = (await db.query.apiKeyTable.findMany({ where: { userId } })).map((key) => key.name);
  expect(names).not.toContain("escalated");
});

// A team key is refused every account-level operation whatever its scopes, so granting it one is
// writing a permission no request can exercise. Refused at both write paths, not filtered away:
// silently dropping a requested scope would hand back a key weaker than the caller asked for.
test.skipIf(!ACCOUNT_ONLY_SCOPE)("a team key cannot be minted with an account-only scope", async () => {
  const { teamId, ownerId } = await seedTeam();
  authState.current = sessionFor(ownerId);

  await expect(
    createApplicationApiKeyService().createApiKey({ teamId, name: "over-granted", scopes: [TEAM_SCOPE, ACCOUNT_ONLY_SCOPE!] }),
  ).rejects.toMatchObject({ code: "INPUT_PARSE_ERROR" });

  // Nothing was written: the refusal precedes the INSERT, not just the response.
  const rows = await db.query.apiKeyTable.findMany({ where: { teamId } });
  expect(rows).toEqual([]);

  // The same scope on a personal key is exactly what it is for.
  await expect(
    createApplicationApiKeyService().createApiKey({ name: "personal", scopes: [ACCOUNT_ONLY_SCOPE!] }),
  ).resolves.toMatchObject({ key: { scopes: [ACCOUNT_ONLY_SCOPE!], teamId: null } });
});

test.skipIf(!ACCOUNT_ONLY_SCOPE)("a team key cannot be re-scoped into an account-only scope", async () => {
  const { teamId, ownerId } = await seedTeam();
  authState.current = sessionFor(ownerId);

  const created = await createApplicationApiKeyService().createApiKey({ teamId, name: "team", scopes: [TEAM_SCOPE] });

  await expect(
    createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [ACCOUNT_ONLY_SCOPE!] }),
  ).rejects.toMatchObject({ code: "INPUT_PARSE_ERROR" });

  const stored = await db.query.apiKeyTable.findFirst({ where: { id: created.key.id } });
  expect(stored?.scopes).toEqual([TEAM_SCOPE]);
});

// A key written before the rule existed still carries the scope in D1. Every read path narrows it
// away, so the settings page, the REST listing, and the principal resolver agree on the grant.
test.skipIf(!ACCOUNT_ONLY_SCOPE)("a legacy team key lists without its account-only scope", async () => {
  const { teamId, ownerId } = await seedTeam();
  authState.current = sessionFor(ownerId);
  const keyId = uid("akey");
  const storedScopes = [TEAM_SCOPE, ACCOUNT_ONLY_SCOPE!];

  await db.insert(apiKeyTable).values({
    id: keyId,
    userId: ownerId,
    teamId,
    name: "legacy",
    keyHash: uid("hash"),
    keyPrefix: "prefix",
    last4: "0000",
    scopes: storedScopes,
  });

  const listed = await createApplicationApiKeyService().listTeamApiKeys({ teamId });
  expect(listed.map((key) => key.id)).toEqual([keyId]);
  expect(listed[0].scopes).toEqual([TEAM_SCOPE]);

  // The read narrows; the row is left alone, so nothing needs a migration.
  const stored = await db.query.apiKeyTable.findFirst({ where: { id: keyId } });
  expect(stored?.scopes).toEqual(storedScopes);
});

// Minting is account-level, and the service says so itself rather than trusting the route: a team
// key that reached this far could otherwise widen its own audience one generation at a time.
test("a team-scoped credential cannot mint a key at all", async () => {
  const { teamId, ownerId } = await seedTeam();
  authState.current = sessionFor(ownerId);
  // Every scope granted, so the refusal below can only come from the audience, not the scope check.
  const principal = buildKeyPrincipal({
    userId: ownerId,
    scopes: [...API_SCOPE_NAMES],
    audience: { type: "team", teamId },
  });

  for (const params of [{ name: "own team", teamId }, { name: "personal" }]) {
    await expect(
      runWithPrincipal(principal, () => createApplicationApiKeyService().createApiKey({ ...params, scopes: [SCOPE] })),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }

  expect(await db.query.apiKeyTable.findMany({ where: { userId: ownerId } })).toEqual([]);
});

// ---------------------------------------------------------------------------
// Re-scoping an existing key. The secret is untouched, so every guard that governs minting one
// governs this too — a key whose scopes can be widened is a key that can be escalated.
// ---------------------------------------------------------------------------

test("scopes are replaced wholesale, not merged, and the stored row agrees", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);

  const created = await createApplicationApiKeyService().createApiKey({ name: "CI", scopes: [...API_SCOPE_NAMES], expiresAt: new Date(Date.now() + 3_600_000) });
  const original = await db.query.apiKeyTable.findFirst({ where: { id: created.key.id } });
  const updated = await createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [SCOPE, SCOPE] });

  // Duplicates collapse on this path exactly as they do on creation.
  expect(updated.scopes).toEqual([SCOPE]);
  expect(updated.id).toBe(created.key.id);
  expect(updated.name).toBe(created.key.name);

  const stored = await db.query.apiKeyTable.findFirst({ where: { id: created.key.id } });
  expect(stored?.scopes).toEqual([SCOPE]);
  // Nothing but the grant moves: the secret's hash and the key's identity are left alone.
  expect(stored).toMatchObject({
    userId, teamId: null, name: "CI", keyHash: original?.keyHash,
    keyPrefix: original?.keyPrefix, last4: original?.last4,
    createdAt: original?.createdAt, expiresAt: original?.expiresAt,
  });
  expect(updated).not.toHaveProperty("secret");
  expect(updated).not.toHaveProperty("keyHash");
});

test("an empty or unknown scope set is refused before anything is written", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const created = await createApplicationApiKeyService().createApiKey({ name: "CI", scopes: [SCOPE] });

  for (const scopes of [[], ["nope:write"]]) {
    await expect(createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes })).rejects.toMatchObject({
      code: "INPUT_PARSE_ERROR",
    });
  }

  const stored = await db.query.apiKeyTable.findFirst({ where: { id: created.key.id } });
  expect(stored?.scopes).toEqual([SCOPE]);
});

// Missing, foreign, and revoked all answer the same way, so a caller learns nothing about which
// key ids exist — and a revoked row stays as unactionable as it is invisible.
test("a nonexistent, foreign, or revoked key is not found", async () => {
  const [ownerId, strangerId] = await Promise.all([seedUser(), seedUser()]);

  authState.current = sessionFor(ownerId);
  const created = await createApplicationApiKeyService().createApiKey({ name: "mine", scopes: [SCOPE] });
  const revoked = await createApplicationApiKeyService().createApiKey({ name: "gone", scopes: [SCOPE] });
  await createApplicationApiKeyService().revokeApiKey({ keyId: revoked.key.id });

  await expect(
    createApplicationApiKeyService().updateApiKeyScopes({ keyId: uid("akey"), scopes: [SCOPE] }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(
    createApplicationApiKeyService().updateApiKeyScopes({ keyId: revoked.key.id, scopes: [SCOPE] }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });

  authState.current = sessionFor(strangerId);
  await expect(
    createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [SCOPE] }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
});

test("a team key is re-scoped only by a member holding MANAGE_API_KEYS", async () => {
  const { teamId, ownerId, memberId } = await seedTeam();

  authState.current = sessionFor(ownerId);
  // Every scope a team key may hold, so the refusal below is about the permission, not the grant.
  const created = await createApplicationApiKeyService().createApiKey({ teamId, name: "owned", scopes: [...TEAM_KEY_SCOPES] });

  authState.current = sessionFor(memberId);
  await expect(
    createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [TEAM_SCOPE] }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });

  const untouched = await db.query.apiKeyTable.findFirst({ where: { id: created.key.id } });
  expect(untouched?.scopes).toEqual([...TEAM_KEY_SCOPES]);

  authState.current = sessionFor(ownerId);
  await expect(createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [TEAM_SCOPE] })).resolves
    .toMatchObject({ scopes: [TEAM_SCOPE] });
});

test("re-scoping is refused without a verified session", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const created = await createApplicationApiKeyService().createApiKey({ name: "CI", scopes: [SCOPE] });

  authState.current = null;
  await expect(
    createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [SCOPE] }),
  ).rejects.toMatchObject({ code: "NOT_AUTHORIZED" });

  authState.current = unverifiedSessionFor(userId);
  await expect(
    createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [SCOPE] }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
});

// Same escalation ceiling as creation: a bearer credential can only ever leave a key a subset of
// itself, while a cookie session (no ALS principal) may still grant the whole catalog.
test.skipIf(!OTHER_SCOPE)("a scoped credential cannot widen a key past its own grant", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const created = await createApplicationApiKeyService().createApiKey({ name: "CI", scopes: [SCOPE] });
  const principal = buildKeyPrincipal({ userId, scopes: [SCOPE] });

  await expect(
    runWithPrincipal(principal, () =>
      createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [OTHER_SCOPE!] }),
    ),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });

  await expect(
    runWithPrincipal(principal, () => createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [SCOPE] })),
  ).resolves.toMatchObject({ scopes: [SCOPE] });

  await expect(
    createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [OTHER_SCOPE!] }),
  ).resolves.toMatchObject({ scopes: [OTHER_SCOPE!] });
});

// Re-scoping is account-level for the same reason minting is: a team credential that could edit a
// key would otherwise widen its own audience one generation at a time.
test("a team-scoped credential cannot re-scope any key", async () => {
  const { teamId, ownerId } = await seedTeam();
  authState.current = sessionFor(ownerId);

  const personal = await createApplicationApiKeyService().createApiKey({ name: "personal", scopes: [SCOPE] });
  const teamKey = await createApplicationApiKeyService().createApiKey({ teamId, name: "team", scopes: [TEAM_SCOPE] });
  // Every scope granted, so the refusals below can only come from the audience.
  const principal = buildKeyPrincipal({
    userId: ownerId,
    scopes: [...API_SCOPE_NAMES],
    audience: { type: "team", teamId },
  });

  for (const keyId of [personal.key.id, teamKey.key.id]) {
    await expect(
      runWithPrincipal(principal, () => createApplicationApiKeyService().updateApiKeyScopes({ keyId, scopes: [...API_SCOPE_NAMES] })),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }
});

test("the key hash is unique across the table", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const created = await createApplicationApiKeyService().createApiKey({ name: "CI", scopes: [SCOPE] });
  const stored = await db.query.apiKeyTable.findFirst({ where: { id: created.key.id } });

  await expect(
    db.insert(apiKeyTable).values({
      id: uid("akey"),
      userId,
      name: "clone",
      keyHash: stored!.keyHash,
      keyPrefix: stored!.keyPrefix,
      last4: stored!.last4,
      scopes: [SCOPE],
    }),
  ).rejects.toThrow();
});

// The bulk delete behind an owner revoke, a ban, a role demotion, and the retention sweep. It
// stamps each chunk revoked before it deletes it, so a chunk D1 refuses is left dead: the sweep
// collects only revoked or expired rows, and a live row nothing lists would sit there forever.
test("a delete the database refuses leaves the keys dead, not live", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);

  const first = await createApplicationApiKeyService().createApiKey({ name: "one", scopes: [SCOPE] });
  const second = await createApplicationApiKeyService().createApiKey({ name: "two", scopes: [SCOPE] });
  const keyIds = [first.key.id, second.key.id];

  d1Failure.deletesToFail = 1;

  await expect(createApplicationApiKeyMaintenance().deleteApiKeysByIds({ ids: keyIds })).rejects.toThrow();

  const dead = await db
    .select({ id: apiKeyTable.id })
    .from(apiKeyTable)
    .where(and(inArray(apiKeyTable.id, keyIds), isDeadApiKey({ now: new Date() })));

  expect(dead.map((row) => row.id).sort()).toEqual([...keyIds].sort());
});

// The preview counts the same set the ban deletes: every row the user holds. An expired key and a
// revoked leftover are both rows a ban takes, so staff must be told about them.
test("the ban preview counts every key row, expired and revoked leftovers included", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);

  await createApplicationApiKeyService().createApiKey({ name: "live", scopes: [SCOPE] });
  await createApplicationApiKeyService().createApiKey({
    name: "expired",
    scopes: [SCOPE],
    expiresAt: new Date(Date.now() - 60_000),
  });
  const leftover = await createApplicationApiKeyService().createApiKey({ name: "leftover", scopes: [SCOPE] });
  await db
    .update(apiKeyTable)
    .set({ revokedAt: new Date() })
    .where(inArray(apiKeyTable.id, [leftover.key.id]));

  const impact = await createApplicationAccountBanAdministration().getUserBanImpact({ userId });

  expect(impact.apiKeyCount).toBe(3);
});


test("audit snapshots preserve identity and scope deltas after key deletion", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const created = await createApplicationApiKeyService().createApiKey({ name: "audited", scopes: [...API_SCOPE_NAMES] });
  await createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [SCOPE] });
  await createApplicationApiKeyService().revokeApiKey({ keyId: created.key.id });
  const events = await db.select().from(apiKeyEventTable).where(inArray(apiKeyEventTable.keyId, [created.key.id]));
  expect(events).toHaveLength(3);
  expect(events.find((event) => event.event === "created")).toMatchObject({
    userId, teamId: null, actorKind: "user", actorId: userId,
    keyName: "audited", keyPrefix: created.key.keyPrefix, last4: created.key.last4,
    keyCreatedAt: created.key.createdAt.toISOString(), keyExpiresAt: null,
    beforeScopes: null, afterScopes: [...API_SCOPE_NAMES],
  });
  expect(events.find((event) => event.event === "scopes-updated")).toMatchObject({
    beforeScopes: [...API_SCOPE_NAMES], afterScopes: [SCOPE],
  });
  expect(events.find((event) => event.event === "revoked")).toMatchObject({ beforeScopes: [SCOPE], afterScopes: null });
  expect(JSON.stringify(events)).not.toContain(created.secret);
  expect(events[0]).not.toHaveProperty("keyHash");
  expect(await db.query.apiKeyTable.findFirst({ where: { id: created.key.id } })).toBeUndefined();
});

test("audit insertion failure rolls back creation, scope updates and revocation", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const created = await createApplicationApiKeyService().createApiKey({ name: "atomic", scopes: [...API_SCOPE_NAMES] });
  await db.$client.prepare(`CREATE TRIGGER reject_api_key_event BEFORE INSERT ON api_key_event
    BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END`).run();
  try {
    await expect(createApplicationApiKeyService().createApiKey({ name: "must rollback", scopes: [SCOPE] })).rejects.toThrow();
    await expect(createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [SCOPE] })).rejects.toThrow();
    await expect(createApplicationApiKeyService().revokeApiKey({ keyId: created.key.id })).rejects.toThrow();
    const keys = await db.query.apiKeyTable.findMany({ where: { userId } });
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatchObject({ id: created.key.id, scopes: [...API_SCOPE_NAMES], revokedAt: null });
    const events = await db.select().from(apiKeyEventTable).where(inArray(apiKeyEventTable.keyId, [created.key.id]));
    expect(events).toHaveLength(1);
  } finally {
    await db.$client.prepare("DROP TRIGGER reject_api_key_event").run();
  }
});

test("disabled feature blocks create and update while browser listing and revoke recover", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const created = await createApplicationApiKeyService().createApiKey({ name: "paused", scopes: [SCOPE] });
  await db.insert(featureOverrideTable).values({ key: "apiKeys", overrideValue: false, revision: 1,
    updatedAt: new Date().toISOString(), updatedByUserId: userId });
  await expect(createApplicationApiKeyService().createApiKey({ name: "blocked", scopes: [SCOPE] })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  await expect(createApplicationApiKeyService().updateApiKeyScopes({ keyId: created.key.id, scopes: [SCOPE] })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  expect((await createApplicationApiKeyService().listUserApiKeys()).some((key) => key.id === created.key.id)).toBe(true);
  await expect(createApplicationApiKeyService().revokeApiKey({ keyId: created.key.id })).resolves.toEqual({ success: true });
});

test("a finite parent issues a child with the same finite expiry", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const expiresAt = new Date(Math.floor((Date.now() + 600_000) / 1000) * 1000);
  const parent = await createApplicationApiKeyService().createApiKey({ name: "finite parent", scopes: [SCOPE], expiresAt });
  const principal = { ...buildKeyPrincipal({ userId, scopes: [SCOPE] }), keyId: parent.key.id };
  await expect(runWithPrincipal(principal, () => createApplicationApiKeyService().createApiKey({ name: "bounded child", scopes: [SCOPE], expiresAt })))
    .resolves.toMatchObject({ key: { expiresAt } });
});

test("bulk revoke and expiry retain one distinct durable event per key", async () => {
  const userId = await seedUser();
  authState.current = sessionFor(userId);
  const first = await createApplicationApiKeyService().createApiKey({ name: "bulk one", scopes: [SCOPE] });
  const second = await createApplicationApiKeyService().createApiKey({ name: "bulk two", scopes: [SCOPE] });
  const past = new Date(Date.now() - 60_000);
  const third = await createApplicationApiKeyService().createApiKey({ name: "expired one", scopes: [SCOPE], expiresAt: past });
  const fourth = await createApplicationApiKeyService().createApiKey({ name: "expired two", scopes: [SCOPE], expiresAt: past });
  await createApplicationApiKeyMaintenance().deleteApiKeysByIds({ ids: [first.key.id, second.key.id],
    actor: { actorKind: "admin", actorId: userId, reason: "Retire integration" } });
  await createApplicationApiKeyMaintenance().deleteApiKeysByIds({ ids: [third.key.id, fourth.key.id], onlyDeadAt: new Date() });
  const keyIds = [first.key.id, second.key.id, third.key.id, fourth.key.id];
  const events = await db.select().from(apiKeyEventTable).where(inArray(apiKeyEventTable.keyId, keyIds));
  expect(events).toHaveLength(8);
  expect(new Set(events.map((event) => event.id)).size).toBe(8);
  for (const key of [first, second]) {
    expect(events.find((event) => event.event === "revoked" && event.keyId === key.key.id)).toMatchObject({
      actorKind: "admin", actorId: userId, reason: "Retire integration", keyName: key.key.name,
      keyPrefix: key.key.keyPrefix, last4: key.key.last4, beforeScopes: [SCOPE], afterScopes: null,
    });
  }
  for (const key of [third, fourth]) {
    expect(events.find((event) => event.event === "expired" && event.keyId === key.key.id)).toMatchObject({
      actorKind: "system", keyName: key.key.name, keyExpiresAt: new Date(Math.floor(past.getTime() / 1000) * 1000).toISOString(),
    });
  }
  expect(await db.query.apiKeyTable.findMany({ where: { id: { in: keyIds } } })).toEqual([]);
  await db.delete(userTable).where(inArray(userTable.id, [userId]));
  expect(await db.select().from(apiKeyEventTable).where(inArray(apiKeyEventTable.keyId, keyIds))).toHaveLength(8);
});
