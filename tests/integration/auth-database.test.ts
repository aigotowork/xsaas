/** @aiPurpose Verify last-method passkey deletion is atomic under real D1 races and native endpoint context. */
import { runWithEndpointContext, tryGetCurrentAuthEndpointContext } from "@better-auth/core/context";
import { betterAuth, type BetterAuthOptions, type User } from "better-auth";
import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { accountTable, passKeyCredentialTable, userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { createAuthDatabase } from "@xsaas/saas-server/modules/identity/repository/index.ts";
import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";

test("two concurrent native final-key deletes leave one key in actual D1", async () => {
  const setup = await nativeContext();
  const keys = await getDB().insert(passKeyCredentialTable).values([key(setup.userId), key(setup.userId)]).returning();
  const outcomes = await Promise.allSettled(keys.map((entry) => setup.remove(entry.id)));
  expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1);
  expect(outcomes.find((outcome) => outcome.status === "rejected")).toMatchObject({ reason: { body: { code: "LAST_AUTH_METHOD" } } });
  expect(await getDB().select().from(passKeyCredentialTable).where(eq(passKeyCredentialTable.userId, setup.userId))).toHaveLength(1);
});

test("a disabled external provider cannot justify deleting the final key on D1", async () => {
  const setup = await nativeContext();
  const [entry] = await getDB().insert(passKeyCredentialTable).values(key(setup.userId)).returning();
  await getDB().insert(accountTable).values({ userId: setup.userId, accountId: setup.userId, providerId: "google" });
  await expect(setup.remove(entry.id)).rejects.toMatchObject({ body: { code: "LAST_AUTH_METHOD" } });
  setup.providers.push("google");
  await setup.remove(entry.id);
  expect(await getDB().select().from(passKeyCredentialTable).where(eq(passKeyCredentialTable.userId, setup.userId))).toEqual([]);
});

test("a credential password is a usable D1 fallback and a foreign owner's key remains", async () => {
  const setup = await nativeContext();
  const [entry] = await getDB().insert(passKeyCredentialTable).values(key(setup.userId)).returning();
  await getDB().insert(accountTable).values({ userId: setup.userId, accountId: setup.userId, providerId: "credential", password: "stored-hash" });
  const [other] = await getDB().insert(userTable).values({ email: `${crypto.randomUUID()}@example.test` }).returning();
  const [foreign] = await getDB().insert(passKeyCredentialTable).values(key(other.id)).returning();
  await setup.remove(foreign.id);
  expect(await getDB().select().from(passKeyCredentialTable).where(eq(passKeyCredentialTable.id, foreign.id))).toHaveLength(1);
  await setup.remove(entry.id);
  expect(await getDB().select().from(passKeyCredentialTable).where(eq(passKeyCredentialTable.userId, setup.userId))).toEqual([]);
});

async function nativeContext() {
  const db = getDB();
  const [user] = await db.insert(userTable).values({
    name: "Passkey Owner", email: `${crypto.randomUUID()}@example.test`, emailVerified: true, emailVerifiedAt: new Date(),
  }).returning();
  // The endpoint-context API uses BetterAuthOptions, while the application auth factory retains narrower inferred plugin options.
  const context = await betterAuth<BetterAuthOptions>(createApplicationAuth().options).$context;
  const session = await context.internalAdapter.createSession(user.id);
  const nativeUser = await context.adapter.findOne<User>({ model: "user", where: [{ field: "id", value: user.id }] });
  if (!session || !nativeUser) {
    throw new Error("Native test identity missing");
  }
  const providers: string[] = [];
  const adapter = createAuthDatabase({
    readPasskeyDeletion: () => {
      const endpoint = tryGetCurrentAuthEndpointContext();
      return { active: endpoint?.path === "/passkey/delete-passkey", userId: endpoint?.context.session?.user.id };
    },
    db, registration: async () => ({ candidate: null, method: "password" }), availableProviderIds: async () => providers,
    promotion: {
      prepareRegistration: () => { throw new Error("Passkey deletion must not write registration facts"); },
      prepareEmailVerified: () => { throw new Error("Passkey deletion must not write verification facts"); },
    },
    now: () => new Date(),
  })(context.options);
  return {
    userId: user.id,
    providers,
    remove: (id: string) => runWithEndpointContext({
      path: "/passkey/delete-passkey", context: { ...context, adapter, session: { session, user: nativeUser } },
    }, () => adapter.delete({ model: "passkey", where: [{ field: "id", value: id }] })),
  };
}

function key(userId: string) {
  return { userId, credentialID: crypto.randomUUID(), publicKey: "test-public-key", counter: 0, deviceType: "singleDevice", backedUp: false };
}
