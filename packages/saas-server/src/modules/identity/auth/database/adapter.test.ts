/** @aiPurpose Exercise the atomic last-auth-method deletion guard through the installed auth adapter and real SQLite. */
import { drizzle } from "drizzle-orm/d1";
import { passkey } from "@better-auth/passkey";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createSqliteD1 } from "@xsaas/app/tests/fixtures/sqlite-d1.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { accountTable, passKeyCredentialTable, userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { createAuthDatabase } from "@xsaas/saas-server/modules/identity/repository/index.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";

const runtime = vi.hoisted(() => ({ db: undefined as unknown, path: "/passkey/delete-passkey", userId: "owner", providers: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({ getDB: () => runtime.db }));

let fixture: ReturnType<typeof createSqliteD1>;

beforeEach(async () => {
  fixture = createSqliteD1({ tables: [userTable, accountTable, passKeyCredentialTable] });
  runtime.db = drizzle(fixture.database);
  runtime.path = "/passkey/delete-passkey";
  runtime.providers = [];
  const [user] = await getDB().insert(userTable).values({ email: "owner@example.test" }).returning();
  runtime.userId = user.id;
});
afterEach(() => fixture.sqlite.close());

describe("native passkey deletion", () => {
  test("racing deletion of two final keys retains one usable authentication method", async () => {
    const keys = await passkeys();
    const outcomes = await Promise.allSettled(keys.map((key) => removeKey(key.id)));
    expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1);
    expect(outcomes.find((outcome) => outcome.status === "rejected")).toMatchObject({
      reason: { status: "FORBIDDEN", body: { code: "LAST_AUTH_METHOD" } },
    });
    expect(await getDB().select().from(passKeyCredentialTable)).toHaveLength(1);
  });

  test("a disabled social provider is not a usable fallback", async () => {
    const [key] = await passkeys({ count: 1 });
    await account({ providerId: "google" });
    await expect(removeKey(key.id)).rejects.toMatchObject({ body: { code: "LAST_AUTH_METHOD" } });
    expect(await getDB().select().from(passKeyCredentialTable)).toHaveLength(1);
    runtime.providers = ["google"];
    await removeKey(key.id);
    expect(await getDB().select().from(passKeyCredentialTable)).toEqual([]);
  });

  test.each(["", null])("a credential with password %s does not permit removal", async (password) => {
    const [key] = await passkeys({ count: 1 });
    await account({ providerId: "credential", password });
    runtime.providers = ["credential"];
    await expect(removeKey(key.id)).rejects.toMatchObject({ body: { code: "LAST_AUTH_METHOD" } });
  });

  test("a nonempty password permits removal of the final passkey", async () => {
    const [key] = await passkeys({ count: 1 });
    await account({ providerId: "credential", password: "stored-password-hash" });
    await removeKey(key.id);
    expect(await getDB().select().from(passKeyCredentialTable)).toEqual([]);
  });

  test("a foreign owner's key cannot be deleted even with a usable fallback", async () => {
    const [other] = await getDB().insert(userTable).values({ email: "other@example.test" }).returning();
    const [key] = await passkeys({ count: 1, userId: other.id });
    await account({ providerId: "credential", password: "stored-password-hash" });
    await removeKey(key.id);
    expect(await getDB().select().from(passKeyCredentialTable)).toMatchObject([{ id: key.id, userId: other.id }]);
  });

  test("another user's account cannot serve as the fallback", async () => {
    const [other] = await getDB().insert(userTable).values({ email: "other@example.test" }).returning();
    const [key] = await passkeys({ count: 1 });
    await account({ providerId: "google", userId: other.id });
    runtime.providers = ["google"];
    await expect(removeKey(key.id)).rejects.toMatchObject({ body: { code: "LAST_AUTH_METHOD" } });
  });

  test("non-native deletes retain the default adapter behavior", async () => {
    const [key] = await passkeys({ count: 1 });
    runtime.path = "/administrative-cleanup";
    await removeKey(key.id);
    expect(await getDB().select().from(passKeyCredentialTable)).toEqual([]);
  });
});

test("password-only storage refuses user creation and verification without silently dropping atomic producer writes", async () => {
  const adapter = createAuthDatabase({ db: getDB(), now: () => new Date() })({
    advanced: { database: { generateId: false } },
    user: { additionalFields: { preferredLocale: { type: "string", required: false } } },
  });
  await expect(adapter.create({ model: "user", data: { email: "unselected@example.test", name: "Unselected" } })).rejects.toMatchObject({ body: { code: "AUTH_CAPABILITY_UNAVAILABLE" } });
  await expect(adapter.update({ model: "user", where: [{ field: "id", value: runtime.userId }], update: { emailVerified: true } })).rejects.toMatchObject({ body: { code: "AUTH_CAPABILITY_UNAVAILABLE" } });
  expect(await getDB().select().from(userTable)).toHaveLength(1);
  expect((await getDB().select().from(userTable))[0].emailVerified).not.toBe(true);
  await adapter.update({ model: "user", where: [{ field: "id", value: runtime.userId }], update: { preferredLocale: DEFAULT_LOCALE } });
  expect(await getDB().select().from(userTable)).toMatchObject([{ id: runtime.userId, preferredLocale: DEFAULT_LOCALE }]);
});

test("registration and email verification commit identity writes when optional promotion is omitted", async () => {
  const verifiedAt = new Date("2026-06-01T10:00:00.000Z");
  let currentTime = verifiedAt;
  const adapter = createAuthDatabase({
    db: getDB(),
    registration: async () => ({ method: "password", candidate: null }),
    now: () => currentTime,
  })({
    advanced: { database: { generateId: false } },
    user: { additionalFields: { emailVerifiedAt: { type: "date", required: false } } },
  });

  const created = await adapter.create({
    model: "user",
    data: { email: "no-promotion@example.test", name: "No Promotion", emailVerified: false },
  }) as { id: string; email: string; emailVerified: boolean; emailVerifiedAt: Date | null };
  expect(created).toMatchObject({ email: "no-promotion@example.test", emailVerified: false, emailVerifiedAt: null });

  const verified = await adapter.update({
    model: "user",
    where: [{ field: "id", value: created.id }],
    update: { emailVerified: true },
  }) as { id: string; emailVerified: boolean; emailVerifiedAt: Date | null };
  expect(verified).toMatchObject({ id: created.id, emailVerified: true, emailVerifiedAt: verifiedAt });

  currentTime = new Date("2026-06-02T12:00:00.000Z");
  const reverified = await adapter.update({
    model: "user",
    where: [{ field: "id", value: created.id }],
    update: { emailVerified: true },
  }) as { id: string; emailVerified: boolean; emailVerifiedAt: Date | null };
  expect(reverified.emailVerifiedAt).toEqual(verifiedAt);
});

function removeKey(id: string) {
  const adapter = createAuthDatabase({
    readPasskeyDeletion: () => ({ active: runtime.path === "/passkey/delete-passkey", userId: runtime.userId }),
    db: getDB(), registration: async () => ({ method: "password", candidate: null }), availableProviderIds: async () => runtime.providers,
    promotion: {
      prepareRegistration: () => { throw new Error("Passkey deletion must not write registration facts"); },
      prepareEmailVerified: () => { throw new Error("Passkey deletion must not write verification facts"); },
    },
    now: () => new Date(),
  })({ plugins: [passkey()], advanced: { database: { generateId: false } } });
  return adapter.delete({ model: "passkey", where: [{ field: "id", value: id }] });
}

function passkeys({ count = 2, userId = runtime.userId }: { count?: number; userId?: string } = {}) {
  return getDB().insert(passKeyCredentialTable).values(Array.from({ length: count }, (_, index) => ({
    userId, credentialID: `credential-${index}`, publicKey: "public-key", counter: 0, deviceType: "singleDevice", backedUp: false,
  }))).returning();
}

async function account({ providerId, password = null, userId = runtime.userId }: { providerId: string; password?: string | null; userId?: string }) {
  await getDB().insert(accountTable).values({ userId, providerId, accountId: userId, password });
}
