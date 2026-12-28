/** @aiPurpose Exercise actual SQLite graph writes, first-verification snapshots and private projections. */
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { drizzle } from "drizzle-orm/d1";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createAuthDatabase } from "@xsaas/saas-server/modules/identity/repository/index.ts";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { createApplicationPromotionAccountFacts } from "@xsaas/saas-server/composition/promotion/accounts.ts";
import { createD1PromotionReferralsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import type { ReferralRegistration } from "../contracts";
import { createPromotionReferralsService } from "../service";
import { maskReferralName, REFERRAL_CANDIDATE_TTL_SECONDS, selectReferralCandidate } from "../rules";
import type { CampaignTerms, PromotionActor } from "../../contracts";

const runtime = vi.hoisted(() => ({ db: undefined as unknown, nextId: 0, admissionsEnabled: true }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({ getDB: () => runtime.db }));
vi.mock("@xsaas/saas-server/runtime/utils/random-token.ts", () => ({ createRandomId: () => `generated_${runtime.nextId++}` }));

let sqlite: DatabaseSync;
let batches = 0;
const now = 1_800_000_000_123;
const terms: CampaignTerms = {
  name: "A configured gift", startsAt: now - 1_000, endsAt: now + 1_000_000,
  limits: { campaignClaims: 100, userClaims: 1, userPeriodClaims: 1, budgetUnits: 100 },
  rules: [{ key: "welcome", kind: "onboarding", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: true }],
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  runtime.nextId = 0;
  runtime.admissionsEnabled = true;
  batches = 0;
  sqlite = new DatabaseSync(":memory:");
  const config = getTableConfig(userTable);
  sqlite.exec(`CREATE TABLE user (${config.columns.map((column) =>
    `"${column.name}" ${column.getSQLType()}${column.primary ? " PRIMARY KEY" : ""}${column.notNull ? " NOT NULL" : ""}`).join(",")})`);
  sqlite.exec(`CREATE UNIQUE INDEX user_email ON user (email)`);
  sqlite.exec(`
    CREATE TABLE team (id TEXT PRIMARY KEY, personalOwnerId TEXT UNIQUE);
    CREATE TABLE promotion_referral_code (referralCodeId TEXT PRIMARY KEY, userId TEXT UNIQUE,
      workspaceId TEXT, code TEXT UNIQUE, createdAt INTEGER, revokedAt INTEGER);
    CREATE TABLE promotion_registration (registrationId TEXT PRIMARY KEY, userId TEXT UNIQUE, method TEXT,
      registeredAt INTEGER, verifiedAt INTEGER, personalWorkspaceId TEXT, referrerUserId TEXT,
      referrerWorkspaceId TEXT, referralCode TEXT, offersJson TEXT, processedAt INTEGER);
    CREATE TABLE promotion_campaign (campaignId TEXT PRIMARY KEY, state TEXT, activeRevision INTEGER);
    CREATE TABLE promotion_campaign_revision (campaignId TEXT, revision INTEGER, terms TEXT, publishedAt INTEGER);
  `);
  const client = {
      prepare,
      batch: async (statements: ReturnType<typeof prepare>[]) => {
        batches++;
        sqlite.exec("BEGIN");
        try {
          const result = [];
          for (const statement of statements) {
            result.push(await statement.run());
          }
          sqlite.exec("COMMIT");
          return result;
        } catch (error) {
          sqlite.exec("ROLLBACK");
          throw error;
        }
      },
  };
  runtime.db = drizzle(client as unknown as D1DatabaseSession);
});

afterEach(() => {
  sqlite.close();
  vi.useRealTimers();
});

describe("atomic account attribution", () => {
  test.each(["password", "google", "github", "oidc"] as const)("%s creates exactly one durable registration without an invite", async (method) => {
    const user = await account({ method });
    expect(batches).toBe(1);
    expect(registration(user.id)).toMatchObject({ userId: user.id, method, registeredAt: now, referralCode: null, verifiedAt: null, offersJson: null });
    expect(user.role).toBe(ROLES_ENUM.USER);
  });

  test("BetterAuth's sequential OAuth transaction retains the registration extension", async () => {
    const adapter = authAdapter({ method: "github" });
    const data = { email: "oauth@example.test", emailVerified: true };
    const user = await adapter.transaction((transaction) => transaction.create<typeof data, { id: string }>({ model: "user", data }));
    expect(registration(user.id)).toMatchObject({ method: "github", verifiedAt: now, offersJson: "[]" });
    expect(batches).toBe(1);
  });

  test("a registration write failure rolls back the new account", async () => {
    sqlite.exec("CREATE TRIGGER reject_registration BEFORE INSERT ON promotion_registration BEGIN SELECT RAISE(ABORT, 'registration failure'); END");
    await expect(account({})).rejects.toThrow("registration failure");
    expect(sqlite.prepare("SELECT * FROM user").all()).toHaveLength(0);
  });

  test("live attribution fixes the referrer's personal target, never the selected team", async () => {
    referrer();
    const user = await account({ candidate: "invite" });
    expect(registration(user.id)).toMatchObject({ referrerUserId: "inviter", referrerWorkspaceId: "personal-inviter", referralCode: "invite" });
  });

  test.each(["revoked", "banned", "unverified", "wrong_workspace", "self"])("%s referrer cannot bind", async (kind) => {
    referrer();
    if (kind === "revoked") {
      sqlite.exec("UPDATE promotion_referral_code SET revokedAt = 1");
    } else if (kind === "banned") {
      sqlite.exec("UPDATE user SET bannedAt = 1");
    } else if (kind === "unverified") {
      sqlite.exec("UPDATE user SET emailVerified = 0");
    } else if (kind === "wrong_workspace") {
      sqlite.exec("UPDATE team SET personalOwnerId = 'someone-else'");
    } else {
      sqlite.exec("UPDATE promotion_referral_code SET userId = 'usr_generated_0'");
    }
    const user = await account({ candidate: "invite" });
    expect(registration(user.id)).toMatchObject({ referrerUserId: null, referrerWorkspaceId: null, referralCode: null });
  });

  test("registration replays preserve the original method, candidate and time", async () => {
    const user = await account({});
    const first = registration(user.id);
    referrer();
    vi.setSystemTime(now + 5000);
    await getDB().$client.batch(facts().prepareRegistration({
      userId: user.id, method: "github", candidate: "invite",
    }));
    expect(registration(user.id)).toEqual(first);
  });

  test("auth updates and linking cannot manufacture new registration facts", async () => {
    await legacyAccount();
    await authAdapter({ candidate: "invite" }).update({ model: "user", where: [{ field: "id", value: "old-account" }], update: { name: "Updated name" } });
    expect(sqlite.prepare("SELECT * FROM promotion_registration").all()).toEqual([]);
  });

  test("an existing email collision cannot create or replace registration attribution", async () => {
    const user = await account({});
    await expect(account({ candidate: "other" })).rejects.toThrow(/UNIQUE/);
    expect(sqlite.prepare("SELECT * FROM promotion_registration").all()).toHaveLength(1);
    expect(registration(user.id).referralCode).toBeNull();
  });
});

describe("trusted first verification", () => {
  test.each([
    { state: "active", expected: 1 },
    { state: "draft", expected: 0 },
    { state: "paused", expected: 0 },
    { state: "ended", expected: 0 },
  ])("PB-WELCOME-01: first verification snapshots $state campaign eligibility", async ({ state, expected }) => {
    campaign();
    sqlite.prepare("UPDATE promotion_campaign SET state = ?").run(state);
    const user = await account({});
    await verifyAccount({ userId: user.id });
    const snapshot = JSON.parse(String(registration(user.id).offersJson));
    expect(snapshot).toHaveLength(expected);
    expect(registration(user.id).verifiedAt).toBe(now);
  });

  test.each([
    { boundary: "window start", startsAt: now, endsAt: now + 1000, publishedAt: now - 1, expected: 1 },
    { boundary: "before window", startsAt: now + 1, endsAt: now + 1000, publishedAt: now - 1, expected: 0 },
    { boundary: "exclusive window end", startsAt: now - 1000, endsAt: now, publishedAt: now - 1, expected: 0 },
    { boundary: "published at verification", startsAt: now - 1, endsAt: now + 1000, publishedAt: now, expected: 1 },
    { boundary: "publication after verification", startsAt: now - 1, endsAt: now + 1000, publishedAt: now + 1, expected: 0 },
  ])("PB-WELCOME-01: $boundary has a stable first-verification decision", async ({ startsAt, endsAt, publishedAt, expected }) => {
    campaign();
    sqlite.prepare("UPDATE promotion_campaign_revision SET terms = ?, publishedAt = ?")
      .run(JSON.stringify({ ...terms, startsAt, endsAt }), publishedAt);
    const user = await account({});
    await verifyAccount({ userId: user.id });
    expect(JSON.parse(String(registration(user.id).offersJson))).toHaveLength(expected);
    const first = registration(user.id);
    vi.setSystemTime(now + 5000);
    await verifyAccount({ userId: user.id });
    expect(registration(user.id)).toEqual(first);
  });

  test("verified Google creation freezes first anchor and offers in the account batch", async () => {
    campaign();
    const user = await account({ method: "google", verified: true });
    expect(batches).toBe(1);
    expect(registration(user.id).verifiedAt).toBe(now);
    expect(JSON.parse(String(registration(user.id).offersJson))).toEqual([{ campaignId: "campaign", campaignRevision: 1, ruleKey: "welcome", terms }]);
  });

  test("repeated verification preserves original timestamp and offers through campaign pause and disabled admissions", async () => {
    campaign();
    const user = await account({});
    await verifyAccount({ userId: user.id });
    const first = registration(user.id);
    sqlite.exec("UPDATE promotion_campaign SET state = 'paused', activeRevision = 2");
    runtime.admissionsEnabled = false;
    vi.setSystemTime(now + 50_000);
    const repeated = await verifyAccount({ userId: user.id });
    expect(registration(user.id)).toEqual(first);
    expect(repeated?.emailVerifiedAt?.getTime()).toBe(now);
  });

  test.each(["password", "google"] as const)("disabled first verification freezes an empty %s snapshot despite later enablement", async (method) => {
    campaign();
    runtime.admissionsEnabled = false;
    const user = await account({ method, verified: method === "google" });
    if (method === "password") {
      await verifyAccount({ userId: user.id });
    }
    const first = registration(user.id);
    expect(first).toMatchObject({ verifiedAt: now, offersJson: "[]", processedAt: null });
    runtime.admissionsEnabled = true;
    vi.setSystemTime(now + 50_000);
    const repeated = await verifyAccount({ userId: user.id });
    expect(registration(user.id)).toEqual(first);
    expect(repeated?.emailVerifiedAt?.getTime()).toBe(now);
  });

  test("no callback is needed for canonical verification and frozen registration to survive", async () => {
    const user = await account({});
    await verifyAccount({ userId: user.id });
    expect(registration(user.id)).toMatchObject({ verifiedAt: now, offersJson: "[]", processedAt: null });
    expect(sqlite.prepare("SELECT emailVerified FROM user WHERE id = ?").get(user.id)?.emailVerified).toBe(1);
  });

  test("PB-RECOVERY-01: failed canonical verification rolls back the first-offer snapshot before retry", async () => {
    campaign();
    const user = await account({});
    sqlite.exec("CREATE TRIGGER reject_verification BEFORE UPDATE OF emailVerified ON user BEGIN SELECT RAISE(ABORT, 'verification write failed'); END");
    await expect(verifyAccount({ userId: user.id })).rejects.toThrow("verification write failed");
    expect(registration(user.id)).toMatchObject({ verifiedAt: null, offersJson: null });
    expect(sqlite.prepare("SELECT emailVerified FROM user WHERE id = ?").get(user.id)?.emailVerified).toBe(0);
    sqlite.exec("DROP TRIGGER reject_verification");
    await verifyAccount({ userId: user.id });
    expect(registration(user.id).verifiedAt).toBe(now);
    expect(JSON.parse(String(registration(user.id).offersJson))).toHaveLength(1);
  });

  test("a snapshot failure rolls back BetterAuth's trusted verification before retry", async () => {
    const user = await account({});
    sqlite.exec("CREATE TRIGGER reject_snapshot BEFORE UPDATE OF verifiedAt ON promotion_registration BEGIN SELECT RAISE(ABORT, 'snapshot failed'); END");
    await expect(verifyAccount({ userId: user.id })).rejects.toThrow("snapshot failed");
    expect(sqlite.prepare("SELECT emailVerified, emailVerifiedAt FROM user WHERE id = ?").get(user.id))
      .toMatchObject({ emailVerified: 0, emailVerifiedAt: null });
    expect(registration(user.id)).toMatchObject({ verifiedAt: null, offersJson: null });
    sqlite.exec("DROP TRIGGER reject_snapshot");
    await verifyAccount({ userId: user.id });
    expect(registration(user.id).verifiedAt).toBe(now);
  });

  test("a verified social create rolls back identity when freezing offers fails", async () => {
    sqlite.exec("CREATE TRIGGER reject_snapshot BEFORE UPDATE OF verifiedAt ON promotion_registration BEGIN SELECT RAISE(ABORT, 'snapshot failed'); END");
    await expect(account({ method: "oidc", verified: true })).rejects.toThrow("snapshot failed");
    expect(sqlite.prepare("SELECT * FROM user").all()).toEqual([]);
    expect(sqlite.prepare("SELECT * FROM promotion_registration").all()).toEqual([]);
  });

  test("untrusted and banned accounts cannot acquire a verification snapshot", async () => {
    const user = await account({});
    await facts().recordEmailVerified({ userId: user.id });
    expect(registration(user.id)).toMatchObject({ verifiedAt: null, offersJson: null });
    sqlite.prepare("UPDATE user SET bannedAt = 1 WHERE id = ?").run(user.id);
    expect(await verifyAccount({ userId: user.id })).toBeNull();
    expect(registration(user.id)).toMatchObject({ verifiedAt: null, offersJson: null });
  });

  test("ordinary user updates cannot overwrite the first trusted timestamp", async () => {
    const user = await account({ verified: true });
    const first = registration(user.id);
    await authAdapter().update({ model: "user", where: [{ field: "id", value: user.id }], update: { name: "Later name", emailVerifiedAt: null } });
    expect(registration(user.id)).toEqual(first);
    expect(sqlite.prepare("SELECT emailVerifiedAt FROM user WHERE id = ?").get(user.id)?.emailVerifiedAt).toBe(now);
  });

  test("verification by email can change the email without losing the snapshot", async () => {
    const user = await account({});
    const result = await authAdapter().update<{ id: string }>({ model: "user", where: [{ field: "email", value: "new@example.test" }], update: { email: "changed@example.test", emailVerified: true } });
    expect(result?.id).toBe(user.id);
    expect(registration(user.id)).toMatchObject({ verifiedAt: now, offersJson: "[]" });
  });

  test("post-commit hook retries preserve frozen facts and identity", async () => {
    const user = await account({ method: "google", verified: true });
    const first = registration(user.id);
    const identity = sqlite.prepare("SELECT * FROM user WHERE id = ?").get(user.id);
    vi.setSystemTime(now + 5000);
    runtime.admissionsEnabled = false;
    await facts().recordEmailVerified({ userId: user.id });
    await facts().recordEmailVerified({ userId: user.id });
    expect(registration(user.id)).toEqual(first);
    expect(sqlite.prepare("SELECT * FROM user WHERE id = ?").get(user.id)).toEqual(identity);
  });

  test("verification of an old account never backfills a registration", async () => {
    await legacyAccount();
    await verifyAccount({ userId: "old-account" });
    expect(sqlite.prepare("SELECT * FROM promotion_registration").all()).toHaveLength(0);
  });
});

describe("customer projection and candidate rules", () => {
  test("one user keeps one code and masked history excludes tenant/account/email fields", async () => {
    referrer();
    const user = await account({ candidate: "invite" });
    await verifyAccount({ userId: user.id });
    const service = referrals();
    expect(await service.getMyCode({ actor: actor() })).toEqual({ ok: true, value: { code: "invite", createdAt: now - 1 } });
    expect(await service.getMySummary({ actor: actor() })).toEqual({ ok: true, value: { code: "invite", codeActive: true, registered: 1, verified: 1 } });
    const list = await service.listMyReferrals({ actor: actor() });
    expect(list.items).toEqual([{ referralId: registration(user.id).registrationId, displayName: "N***", registeredAt: now, verifiedAt: now }]);
    expect(await service.listMyReferrals({ actor: { ...actor(), userId: user.id } })).toEqual({ items: [], nextCursor: null });
    expect(await service.getMyCode({ actor: { ...actor(), personalWorkspaceId: "shared" } })).toMatchObject({ ok: false, error: { code: "target_mismatch" } });
  });

  test("canonical false cannot share a code even when the caller claims verification", async () => {
    referrer();
    sqlite.exec("UPDATE user SET emailVerified = 0 WHERE id = 'inviter'");
    const service = referrals();
    expect(await service.getMyCode({ actor: actor() })).toMatchObject({ ok: false, error: { code: "unverified" } });
    expect(await service.listMyReferrals({ actor: actor() })).toEqual({ items: [], nextCursor: null });
  });

  test("explicit codes take precedence; invalid explicit never falls back; links expire at the boundary", () => {
    const candidate = { code: "first-link", capturedAt: now };
    expect(selectReferralCandidate({ explicitCode: "explicit", candidate, now })).toBe("explicit");
    expect(selectReferralCandidate({ explicitCode: "invalid!", candidate, now })).toBeNull();
    expect(selectReferralCandidate({ candidate, now: now + REFERRAL_CANDIDATE_TTL_SECONDS * 1000 })).toBeNull();
    expect(selectReferralCandidate({ candidate, now: now - 1 })).toBeNull();
    expect(maskReferralName(null)).toBe("***");
  });

  test("referral pages use a stable timestamp/identity cursor without revealing another inviter's rows", async () => {
    referrer();
    const first = await account({ method: "password", candidate: "invite", email: "first@example.test" });
    const second = await account({ method: "github", candidate: "invite", email: "second@example.test" });
    const service = referrals();
    const page = await service.listMyReferrals({ actor: actor(), page: { limit: 1 } });
    expect(page.items).toHaveLength(1);
    const next = await service.listMyReferrals({ actor: actor(), page: { limit: 1, cursor: page.nextCursor! } });
    expect(next.items).toHaveLength(1);
    expect(new Set([...page.items, ...next.items].map((item) => item.referralId))).toEqual(new Set([registration(first.id).registrationId, registration(second.id).registrationId]));
    expect(next.nextCursor).toBeNull();
  });

  test("revocation stops sharing without erasing the inviter's historical summary or rotating their code", async () => {
    referrer();
    await account({ candidate: "invite" });
    sqlite.exec("UPDATE promotion_referral_code SET revokedAt = 1");
    const service = referrals();
    expect(await service.getMyCode({ actor: actor() })).toMatchObject({ ok: false, error: { code: "not_eligible" } });
    expect(await service.getMySummary({ actor: actor() })).toEqual({ ok: true, value: { code: "invite", codeActive: false, registered: 1, verified: 0 } });
    expect(sqlite.prepare("SELECT * FROM promotion_referral_code").all()).toHaveLength(1);
    expect((await service.listMyReferrals({ actor: actor() })).items).toHaveLength(1);
  });
});

function account({ method = "password", candidate = null, verified = false, email = "new@example.test" }: {
  method?: ReferralRegistration["method"]; candidate?: string | null; verified?: boolean; email?: string;
}) {
  const adapter = authAdapter({ method, candidate });
  const data = { email, firstName: "New", emailVerified: verified };
  return adapter.create<typeof data, typeof userTable.$inferSelect>({ model: "user", data });
}

function authAdapter({ method = "password", candidate = null }: { method?: ReferralRegistration["method"]; candidate?: string | null } = {}) {
  return createAuthDatabase({
    readPasskeyDeletion: () => ({ active: false }),
    db: getDB(), promotion: facts(), registration: async () => ({ method, candidate }), now: () => new Date(),
    availableProviderIds: async () => { throw new Error("Registration must not read provider deletion configuration"); },
  })({
    advanced: { database: { generateId: false } },
    user: {
      fields: { image: "avatar" },
      additionalFields: { firstName: { type: "string" }, role: { type: "string" }, emailVerifiedAt: { type: "date" } },
    },
  });
}

function facts() {
  return createApplicationPromotionAccountFacts({
    database: getDB().$client,
    now: Date.now,
    newId: () => `generated_${runtime.nextId++}`,
    admissionsEnabled: () => runtime.admissionsEnabled,
    wakeOnboarding: () => undefined,
  });
}

function referrals() {
  return createPromotionReferralsService({
    repo: createD1PromotionReferralsRepo({ database: getDB().$client }),
    now: Date.now,
    newId: () => `generated_${runtime.nextId++}`,
  });
}

function verifyAccount({ userId }: { userId: string }) {
  return authAdapter().update<typeof userTable.$inferSelect>({ model: "user", where: [{ field: "id", value: userId }], update: { emailVerified: true } });
}

async function legacyAccount() {
  await getDB().insert(userTable).values({ email: "old@example.test" });
  const row = sqlite.prepare("SELECT id FROM user WHERE email = ?").get("old@example.test")!;
  sqlite.prepare("UPDATE user SET id = ? WHERE id = ?").run("old-account", String(row.id));
}

function registration(userId: string) {
  return sqlite.prepare("SELECT * FROM promotion_registration WHERE userId = ?").get(userId)!;
}

function referrer() {
  sqlite.prepare("INSERT INTO user (id, email, emailVerified, firstName, createdAt, updatedAt, role) VALUES (?, ?, ?, ?, ?, ?, ?)").run("inviter", "private@example.test", 1, "Private", now / 1000, now / 1000, ROLES_ENUM.USER);
  sqlite.prepare("INSERT INTO team (id, personalOwnerId) VALUES (?, ?)").run("personal-inviter", "inviter");
  sqlite.prepare("INSERT INTO promotion_referral_code VALUES (?, ?, ?, ?, ?, NULL)").run("code-id", "inviter", "personal-inviter", "invite", now - 1);
}

function campaign() {
  sqlite.exec("INSERT INTO promotion_campaign VALUES ('campaign', 'active', 1)");
  sqlite.prepare("INSERT INTO promotion_campaign_revision VALUES ('campaign', 1, ?, ?)").run(JSON.stringify(terms), now - 1);
}

function actor(): PromotionActor {
  return { userId: "inviter", verified: true, suspended: false, personalWorkspaceId: "personal-inviter" };
}

function prepare(sql: string) {
  let bindings: (string | number | null)[] = [];
  const statement = {
    bind: (...values: (string | number | null)[]) => { bindings = values; return statement; },
    raw: async () => {
      const native = sqlite.prepare(sql);
      native.setReturnArrays(true);
      return native.all(...bindings);
    },
    first: async () => sqlite.prepare(sql).get(...bindings) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...bindings) }),
    run: async () => ({ success: true, results: sqlite.prepare(sql).all(...bindings) }),
  };
  return statement;
}
