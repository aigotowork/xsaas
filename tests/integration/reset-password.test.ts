/// <reference types="@cloudflare/vitest-plugin/types" />
/** @aiPurpose Verify native reset authority and credential writes against real D1. */
import { expect, test } from "vitest";

import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { accountTable, authSessionTable, userTable } from "@xsaas/app/db/schema.ts";
import { createApplicationAccountRecovery } from "@xsaas/saas-server/composition/identity/index.ts";
import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/schemas/authentication/password.schema.ts";
import { hashPassword, verifyPassword } from "@xsaas/saas-server/runtime/utils/password-hasher.ts";

const TOKEN_TTL_MS = 60_000;
const OLD_PASSWORD = "a".repeat(PASSWORD_MIN_LENGTH);
const NEW_PASSWORD = "b".repeat(PASSWORD_MIN_LENGTH);

test("updates the credential account and consumes native reset proof", async () => {
  const user = await createResetUser();
  const token = await createResetToken({ userId: user.id });

  await getDB().insert(authSessionTable).values({ userId: user.id, token: crypto.randomUUID(), expiresAt: new Date(Date.now() + TOKEN_TTL_MS) });
  await expect(createApplicationAccountRecovery().resetPassword({ token, password: NEW_PASSWORD })).resolves.toEqual({ success: true });
  expect(await getDB().query.authSessionTable.findFirst({ where: { userId: user.id } })).toBeUndefined();

  const updated = await getDB().query.accountTable.findFirst({ where: { userId: user.id, providerId: "credential" } });
  const storedHash = updated?.password ?? "";
  expect((await verifyPassword({ storedHash, passwordAttempt: NEW_PASSWORD })).isValid).toBe(true);
  expect((await verifyPassword({ storedHash, passwordAttempt: OLD_PASSWORD })).isValid).toBe(false);
  await expect(createApplicationAccountRecovery().resetPassword({ token, password: OLD_PASSWORD })).rejects.toMatchObject({
    code: "NOT_FOUND", messageKey: "Client.Auth.ResetPassword.errorInvalidToken",
  });
});

test("requires native proof before changing a password", async () => {
  const user = await createResetUser();
  await expect(createApplicationAccountRecovery().resetPassword({ token: "missing-token", password: NEW_PASSWORD })).rejects.toMatchObject({
    code: "NOT_FOUND", messageKey: "Client.Auth.ResetPassword.errorInvalidToken",
  });
  expect(await getPassword(user.id)).toBe(user.password);
});

test("keeps a suspended account's password and native proof unchanged", async () => {
  const user = await createResetUser({ bannedAt: new Date() });
  const token = await createResetToken({ userId: user.id });
  await expect(createApplicationAccountRecovery().resetPassword({ token, password: NEW_PASSWORD })).rejects.toMatchObject({
    code: "FORBIDDEN", messageKey: "Client.Auth.SignIn.errorAccountSuspended",
  });
  expect(await getPassword(user.id)).toBe(user.password);
  const context = await createApplicationAuth().$context;
  expect(await context.internalAdapter.findVerificationValue(`reset-password:${token}`)).not.toBeNull();
});

test("rejects expired native proof without changing the credential account", async () => {
  const user = await createResetUser();
  const token = await createResetToken({ userId: user.id, expired: true });
  await expect(createApplicationAccountRecovery().resetPassword({ token, password: NEW_PASSWORD })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(await getPassword(user.id)).toBe(user.password);
});

async function createResetUser({ bannedAt = null }: { bannedAt?: Date | null } = {}) {
  const password = await hashPassword({ password: OLD_PASSWORD });
  const [user] = await getDB().insert(userTable).values({
    email: `reset-${crypto.randomUUID()}@example.com`, name: "Reset User", role: ROLES_ENUM.USER,
    emailVerified: true, emailVerifiedAt: new Date(), bannedAt,
  }).returning({ id: userTable.id });
  if (!user) {
    throw new Error("Expected reset account fixture to be created.");
  }
  await getDB().insert(accountTable).values({ userId: user.id, accountId: user.id, providerId: "credential", password });
  return { id: user.id, password };
}

async function createResetToken({ userId, expired = false }: { userId: string; expired?: boolean }): Promise<string> {
  const token = crypto.randomUUID();
  const context = await createApplicationAuth().$context;
  await context.internalAdapter.createVerificationValue({
    identifier: `reset-password:${token}`, value: userId,
    expiresAt: new Date(Date.now() + (expired ? -TOKEN_TTL_MS : TOKEN_TTL_MS)),
  });
  return token;
}

async function getPassword(userId: string): Promise<string | null | undefined> {
  return (await getDB().query.accountTable.findFirst({ where: { userId, providerId: "credential" } }))?.password;
}
