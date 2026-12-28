/// <reference types="@cloudflare/vitest-plugin/types" />

import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, test } from "vitest";

import { applyAdministrator as applyNativeAdministrator, inspectAdministrator as inspectNativeAdministrator } from "@xsaas/tooling/setup/admin.ts";
import type { SetupQueryDatabase } from "@xsaas/tooling/setup/contracts.ts";
import { ROLES_ENUM, type UserRole } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/policy/password.ts";
import { accountTable, passKeyCredentialTable, userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { hashPassword, verifyPassword } from "@xsaas/saas-server/runtime/utils/password-hasher.ts";

const db = drizzle(env.D1_DB);
const EMAIL = "operator@example.com";
const PASSWORD = "synthetic operator password";
const ENVIRONMENT = {
  GOOGLE_CLIENT_ID: "synthetic-google", GOOGLE_CLIENT_SECRET: "synthetic-private",
  GITHUB_CLIENT_ID: "synthetic-github", GITHUB_CLIENT_SECRET: "synthetic-private",
  OIDC_PROVIDER_ID: "company", OIDC_PROVIDER_NAME: "Company", OIDC_ISSUER_URL: "https://identity.example.com",
  OIDC_CLIENT_ID: "synthetic-client", OIDC_CLIENT_SECRET: "synthetic-private",
};

function inspectAdministrator(input: Parameters<typeof inspectNativeAdministrator>[0]) {
  return inspectNativeAdministrator({ environment: ENVIRONMENT, ...input });
}

function applyAdministrator(input: Parameters<typeof applyNativeAdministrator>[0]) {
  return applyNativeAdministrator({ environment: ENVIRONMENT, ...input });
}

const query: SetupQueryDatabase = async (queries) => {
  const prepared = queries.map(({ sql, params }) => env.D1_DB.prepare(sql).bind(...params));
  return env.D1_DB.batch(prepared);
};

beforeEach(async () => {
  await db.delete(accountTable);
  await db.delete(passKeyCredentialTable);
  await db.delete(userTable);
});

async function bootstrap({ email = EMAIL, password = PASSWORD, transport = query }: {
  email?: string;
  password?: string;
  transport?: SetupQueryDatabase;
} = {}) {
  const inspection = await inspectAdministrator({ email, query: transport });
  return applyAdministrator({ inspection, email, password, query: transport });
}

async function readUsers() {
  return db.select().from(userTable);
}

async function createGoogleUser({ email, role = ROLES_ENUM.USER }: { email: string; role?: UserRole }) {
  const [user] = await db.insert(userTable).values({ email, role, emailVerified: true }).returning();
  await db.insert(accountTable).values({ userId: user.id, accountId: `google-${user.id}`, providerId: "google" });
  return user;
}

describe("initial administrator on real D1", () => {
  test("inspection is read-only and a fresh explicit operator uses application defaults and compatible hashing", async () => {
    const before = await inspectAdministrator({ email: " Operator@Example.COM ", query });
    expect(before.status).toBe("create");
    expect(before.needsPassword).toBe(true);
    expect(await readUsers()).toEqual([]);

    const result = await applyAdministrator({ inspection: before, password: PASSWORD, query });
    expect(result.manualActions).toEqual([]);
    expect(result.env).toEqual({});
    const [operator] = await readUsers();
    expect(operator.id).toMatch(/^usr_[\w-]{24}$/);
    expect(operator.email).toBe(EMAIL);
    expect(operator.role).toBe(ROLES_ENUM.ADMIN);
    expect(operator.emailVerified).toBe(true);
    expect(operator.emailVerifiedAt).toBeInstanceOf(Date);
    expect(operator.createdAt).toBeInstanceOf(Date);
    expect(operator.updatedAt).toBeInstanceOf(Date);
    expect(operator.updateCounter).toBe(0);
    expect(operator.bannedAt).toBeNull();
    const [credential] = await db.select().from(accountTable).where(eq(accountTable.userId, operator.id));
    expect(credential.providerId).toBe("credential");
    expect(credential.accountId).toBe(operator.id);
    expect(credential.password).toBeTruthy();
    expect((await verifyPassword({ storedHash: credential.password!, passwordAttempt: PASSWORD })).isValid).toBe(true);
    expect((await verifyPassword({ storedHash: credential.password!, passwordAttempt: "another password" })).isValid).toBe(false);
    expect(JSON.stringify(result)).not.toContain(PASSWORD);
    expect(JSON.stringify(result)).not.toContain(credential.password!);
  });

  test("rerun preserves the complete existing administrator and ignores a supplied replacement password", async () => {
    await bootstrap();
    const original = await readUsers();
    const accounts = await db.select().from(accountTable);
    const result = await bootstrap({ password: "x".repeat(PASSWORD_MAX_LENGTH + 1) });
    expect(result.manualActions).toEqual([]);
    expect(await readUsers()).toEqual(original);
    expect(await db.select().from(accountTable)).toEqual(accounts);
    expect((await inspectAdministrator({ query })).status).toBe("ready");
  });

  test.each([PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH])("accepts the current shared password boundary %i", async (length) => {
    const result = await bootstrap({ password: "a".repeat(length) });
    expect(result.manualActions).toEqual([]);
    expect(await readUsers()).toHaveLength(1);
  });

  test("never creates a new record without an explicit bounded password", async () => {
    const inspection = await inspectAdministrator({ email: EMAIL, query });
    for (const password of [undefined, "a".repeat(PASSWORD_MIN_LENGTH - 1), "a".repeat(PASSWORD_MAX_LENGTH + 1)]) {
      const result = await applyAdministrator({ inspection, password, query });
      expect(result.manualActions.length).toBeGreaterThan(0);
      expect(await readUsers()).toEqual([]);
    }
  });

  test.each(["password", "google", "github", ENVIRONMENT.OIDC_PROVIDER_ID, "passkey"])("promotes a verified existing %s account without resetting its identity or credentials", async (method) => {
    const passwordHash = method === "password" ? await hashPassword({ password: "existing credential" }) : null;
    const [original] = await db.insert(userTable).values({
      email: "Operator@Example.COM",
      role: ROLES_ENUM.USER,
      emailVerified: true,
      emailVerifiedAt: new Date(1_700_000_000_000),
      firstName: "Original",
    }).returning();
    if (method !== "passkey") {
      await db.insert(accountTable).values({
        userId: original.id,
        accountId: method === "password" ? original.id : `existing-${method}-identity`,
        providerId: method === "password" ? "credential" : method,
        password: passwordHash,
      });
    }
    if (method === "passkey") {
      await db.insert(passKeyCredentialTable).values({
        userId: original.id,
        credentialID: "existing-credential",
        publicKey: "existing-public-key",
        deviceType: "singleDevice",
        backedUp: false,
        counter: 23,
      });
    }
    const accounts = await db.select().from(accountTable);
    const passkeys = await db.select().from(passKeyCredentialTable);
    const preview = await inspectAdministrator({ email: EMAIL, query });
    expect(preview.status).toBe("promote");
    expect(preview.needsPassword).toBe(false);
    const result = await applyAdministrator({ inspection: preview, password: "ignored replacement", query });
    expect(result.manualActions).toEqual([]);
    expect(result.messages.join(" ")).toMatch(/sign out and sign in again/i);
    const [promoted] = await readUsers();
    expect(promoted).toMatchObject({
      id: original.id,
      role: ROLES_ENUM.ADMIN,
      email: original.email,
      emailVerified: original.emailVerified,
      emailVerifiedAt: original.emailVerifiedAt,
      firstName: original.firstName,
      createdAt: original.createdAt,
    });
    expect(await db.select().from(passKeyCredentialTable)).toEqual(passkeys);
    expect(await db.select().from(accountTable)).toEqual(accounts);
  });

  test.each(["new", "existing"])("an existing administrator closes bootstrap for another %s operator", async (kind) => {
    await bootstrap();
    if (kind === "existing") {
      await createGoogleUser({ email: "another@example.com" });
    }
    const original = await readUsers();
    const result = await bootstrap({ email: "another@example.com" });
    expect(result.manualActions.join(" ")).toContain("bootstrap is closed");
    expect(await readUsers()).toEqual(original);
  });

  test.each(["banned", "unverified", "without-login", "empty-login"])("refuses an existing %s target and preserves the account", async (condition) => {
    const [target] = await db.insert(userTable).values({
      email: EMAIL,
      emailVerified: condition !== "unverified",
      bannedAt: condition === "banned" ? new Date() : null,
    }).returning();
    if (condition !== "without-login") {
      await db.insert(accountTable).values({
        userId: target.id,
        accountId: condition === "empty-login" ? "" : "existing-google-account",
        providerId: "google",
      });
      if (condition === "empty-login") {
        await db.insert(accountTable).values({ userId: target.id, accountId: target.id, providerId: "credential", password: "" });
      }
    }
    const original = await readUsers();
    const preview = await inspectAdministrator({ email: EMAIL, query });
    expect(preview.status).toBe("blocked");
    expect(preview.needsPassword).toBe(false);
    const result = await applyAdministrator({ inspection: preview, password: PASSWORD, query });
    expect(result.manualActions.length).toBeGreaterThan(0);
    expect(await readUsers()).toEqual(original);
  });

  test("case-ambiguous identity is refused, including a matching existing administrator", async () => {
    await createGoogleUser({ email: EMAIL });
    await createGoogleUser({ email: "Operator@Example.com", role: ROLES_ENUM.ADMIN });
    const original = await readUsers();
    const result = await bootstrap();
    expect(result.manualActions.join(" ")).toContain("ambiguous");
    expect(await readUsers()).toEqual(original);
    expect((await inspectAdministrator({ query })).status).toBe("blocked");
  });

  test("an unusable existing administrator still closes bootstrap", async () => {
    await db.insert(userTable).values({ email: "unusable@example.com", role: ROLES_ENUM.ADMIN, bannedAt: new Date() });
    const original = await readUsers();
    const result = await bootstrap();
    expect(result.manualActions.join(" ")).toContain("Recover that account");
    expect(await readUsers()).toEqual(original);
  });

  test.each(["different-emails", "same-email", "existing-user"])("competing %s setups atomically install only one administrator", async (kind) => {
    if (kind === "existing-user") {
      await createGoogleUser({ email: "second@example.com" });
    }
    const secondEmail = kind === "same-email" ? EMAIL : "second@example.com";
    const bothReachedMutation = Promise.withResolvers<void>();
    let arrivals = 0;
    const competingQuery: SetupQueryDatabase = async (queries) => {
      if (/^(insert|update) /.test(queries[0].sql)) {
        arrivals += 1;
        if (arrivals === 2) {
          bothReachedMutation.resolve();
        }
        await bothReachedMutation.promise;
      }
      return query(queries);
    };
    const [firstPreview, secondPreview] = await Promise.all([
      inspectAdministrator({ email: EMAIL, query: competingQuery }),
      inspectAdministrator({ email: secondEmail, query: competingQuery }),
    ]);
    const results = await Promise.all([
      applyAdministrator({ inspection: firstPreview, password: PASSWORD, query: competingQuery }),
      applyAdministrator({ inspection: secondPreview, password: "second explicit password", query: competingQuery }),
    ]);
    expect(arrivals).toBe(2);
    const administrators = await db.select().from(userTable).where(eq(userTable.role, ROLES_ENUM.ADMIN));
    expect(administrators).toHaveLength(1);
    if (kind === "same-email") {
      expect(await readUsers()).toHaveLength(1);
      expect(results.filter((result) => result.messages.join(" ").includes("Another setup attempt"))).toHaveLength(1);
      const [credential] = await db.select().from(accountTable).where(eq(accountTable.userId, administrators[0].id));
      const hash = credential.password!;
      expect(await db.select().from(accountTable)).toHaveLength(1);
      const validPasswords = await Promise.all([PASSWORD, "second explicit password"].map(async (passwordAttempt) => (
        await verifyPassword({ storedHash: hash, passwordAttempt })
      ).isValid));
      expect(validPasswords.filter(Boolean)).toHaveLength(1);
    } else {
      expect(results.filter((result) => result.manualActions.length > 0)).toHaveLength(1);
      expect(await readUsers()).toHaveLength(kind === "existing-user" ? (administrators[0].email === EMAIL ? 2 : 1) : 1);
    }
  });

  test.each(["ban", "unverify", "remove-login", "duplicate", "other-admin"])("promotion rechecks %s changed after inspection inside the mutation", async (change) => {
    const target = await createGoogleUser({ email: EMAIL });
    let interposed = false;
    const changingQuery: SetupQueryDatabase = async (queries) => {
      if (queries[0].sql.startsWith("update ") && !interposed) {
        interposed = true;
        if (change === "duplicate" || change === "other-admin") {
          await createGoogleUser({
            email: change === "duplicate" ? "Operator@Example.com" : "another@example.com",
            role: change === "other-admin" ? ROLES_ENUM.ADMIN : ROLES_ENUM.USER,
          });
        } else {
          await db.update(userTable).set({
            bannedAt: change === "ban" ? new Date() : null,
            emailVerified: change === "unverify" ? false : target.emailVerified,
          }).where(eq(userTable.id, target.id));
          if (change === "remove-login") {
            await db.delete(accountTable).where(eq(accountTable.userId, target.id));
          }
        }
      }
      return query(queries);
    };
    const result = await bootstrap({ transport: changingQuery });
    expect(interposed).toBe(true);
    expect(result.manualActions.length).toBeGreaterThan(0);
    const [unchanged] = await db.select().from(userTable).where(eq(userTable.id, target.id));
    expect(unchanged.role).toBe(ROLES_ENUM.USER);
    expect(await db.select().from(accountTable).where(eq(accountTable.providerId, "credential"))).toEqual([]);
  });
});
