/** @aiPurpose Persist BetterAuth identity writes with immutable registration and first-verification facts. */
import "server-only";

import type { BetterAuthOptions, DBAdapter, Where } from "better-auth";
import { APIError } from "better-auth/api";
import { and, eq, exists, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type { UserRole } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { accountTable, passKeyCredentialTable, userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import type { AuthPromotionWrites, NativePasskeyDeletion } from "./native-contracts";
import type { ReferralRegistration } from "@xsaas/saas-server/modules/promotion/referrals/model.ts";
import { createAuthStorageAdapter } from "./native-storage";

/** Auth owns identity persistence; promotion statements only join its D1 commit boundary. */
export function createAuthDatabase({ db, registration, availableProviderIds, promotion, readPasskeyDeletion, now }: {
  db: ReturnType<typeof getDB>;
  availableProviderIds?: () => Promise<string[]>;
  readPasskeyDeletion?: () => NativePasskeyDeletion;
  now: () => Date;
} & ({ registration: () => Promise<{ candidate: string | null; method: ReferralRegistration["method"] }>; promotion?: AuthPromotionWrites }
  | { registration?: never; promotion?: never })): (options: BetterAuthOptions) => DBAdapter {
  const createDelegate = createAuthStorageAdapter({ db });
  return (options) => {
    const delegate = createDelegate(options);
    // BetterAuth's generic result is reconstructed by its own findOne mapper after the atomic write.
    const adapter = {
      ...delegate,
      // BetterAuth's sequential D1 transaction fallback otherwise supplies the unextended delegate.
      transaction: async (callback) => callback(adapter),
      async create(input: Parameters<DBAdapter["create"]>[0]) {
        if (input.model !== "user") {
          return delegate.create(input);
        }
        if (!registration) {
          throw new APIError("FORBIDDEN", { code: "AUTH_CAPABILITY_UNAVAILABLE", message: "Registration unavailable" });
        }
        const data = userValues(input.data);
        if (!data.email) {
          throw new Error("A new auth user requires an email");
        }
        const promotionStatements = promotion
          ? promotion.prepareRegistration({ userEmail: data.email, ...await registration() })
          : [];
        const query = db.insert(userTable).values({
          ...data,
          emailVerifiedAt: data.emailVerified ? now() : null,
        }).toSQL();
        await db.$client.batch([
          db.$client.prepare(query.sql).bind(...query.params),
          ...promotionStatements,
        ]);
        return delegate.findOne({ model: "user", where: [{ field: "email", value: data.email }], select: input.select });
      },
      async update(input: Parameters<DBAdapter["update"]>[0]) {
        if (input.model !== "user") {
          return delegate.update(input);
        }
        const { emailVerifiedAt: __ignoredTimestamp, ...update } = input.update;
        if (update.emailVerified !== true) {
          return delegate.update({ ...input, update });
        }
        if (!registration) {
          throw new APIError("FORBIDDEN", { code: "AUTH_CAPABILITY_UNAVAILABLE", message: "Email verification unavailable" });
        }
        const target = verificationTarget(input.where);
        const values = userValues(update);
        const query = db.update(userTable).set({
          ...values,
          emailVerifiedAt: sql`coalesce(${userTable.emailVerifiedAt}, ${now().getTime()})`,
        }).where(and(target.where, isNull(userTable.bannedAt))).returning({ id: userTable.id }).toSQL();
        const snapshotAccount = target.account.userEmail && values.email ? { userEmail: values.email } : target.account;
        const [result] = await db.$client.batch<{ id: string }>([
          db.$client.prepare(query.sql).bind(...query.params),
          ...(promotion ? promotion.prepareEmailVerified({ ...snapshotAccount }) : []),
        ]);
        if (result.results.length === 0) {
          return null;
        }
        return delegate.findOne({ model: "user", where: [{ field: "id", value: result.results[0].id }] });
      },
      async delete(input: Parameters<DBAdapter["delete"]>[0]) {
        const deletion = readPasskeyDeletion?.();
        if (input.model !== "passkey" || !deletion?.active) {
          return delegate.delete(input);
        }
        const userId = deletion.userId;
        if (!userId) {
          throw new APIError("UNAUTHORIZED", { code: "UNAUTHORIZED", message: "Authentication required" });
        }
        const [selector] = input.where;
        if (input.where.length !== 1 || selector?.field !== "id" || typeof selector.value !== "string"
          || (selector.operator && selector.operator !== "eq") || (selector.mode && selector.mode !== "sensitive")) {
          throw new APIError("BAD_REQUEST", { code: "INVALID_PASSKEY_ID", message: "A passkey ID is required" });
        }
        const providerIds = (await availableProviderIds?.() ?? []).filter((id) => id !== "credential");
        const owner = and(eq(passKeyCredentialTable.id, selector.value), eq(passKeyCredentialTable.userId, userId));
        const deleted = await db.delete(passKeyCredentialTable).where(and(owner, or(
          exists(db.select({ id: passKeyCredentialTable.id }).from(passKeyCredentialTable).where(and(
            eq(passKeyCredentialTable.userId, userId), ne(passKeyCredentialTable.id, selector.value),
          ))),
          exists(db.select({ id: accountTable.id }).from(accountTable).where(and(eq(accountTable.userId, userId), or(
            and(eq(accountTable.providerId, "credential"), sql`${accountTable.password} <> ''`),
            inArray(accountTable.providerId, providerIds),
          )))),
        ))).returning({ id: passKeyCredentialTable.id });
        if (deleted.length > 0) {
          return;
        }
        const [remaining] = await db.select({ id: passKeyCredentialTable.id }).from(passKeyCredentialTable).where(owner).limit(1);
        if (remaining) {
          throw new APIError("FORBIDDEN", { code: "LAST_AUTH_METHOD", message: "Keep one authentication method" });
        }
      },
    } as DBAdapter;
    return adapter;
  };
}

function userValues(data: AuthUserData): typeof userTable.$inferInsert {
  return {
    name: data.name,
    email: data.email,
    avatar: data.image,
    firstName: data.firstName,
    lastName: data.lastName,
    role: data.role,
    emailVerified: data.emailVerified,
    bannedAt: data.bannedAt,
    preferredLocale: data.preferredLocale,
    signUpIpAddress: data.signUpIpAddress,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

function verificationTarget(where: Where[]) {
  const [selector] = where;
  if (where.length !== 1 || !selector || (selector.operator && selector.operator !== "eq")
    || (selector.mode && selector.mode !== "sensitive") || typeof selector.value !== "string") {
    throw new Error("Auth verification requires a unique user selector");
  }
  if (selector.field === "id") {
    return { where: eq(userTable.id, selector.value), account: { userId: selector.value } };
  }
  if (selector.field === "email") {
    return { where: eq(userTable.email, selector.value), account: { userEmail: selector.value } };
  }
  throw new Error("Auth verification requires user id or email");
}

interface AuthUserData {
  name?: string | null;
  email?: string | null;
  image?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  role?: UserRole;
  emailVerified?: boolean | null;
  bannedAt?: Date | null;
  preferredLocale?: typeof userTable.$inferInsert.preferredLocale;
  signUpIpAddress?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}
