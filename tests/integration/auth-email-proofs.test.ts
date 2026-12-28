/// <reference types="@cloudflare/vitest-plugin/types" />
/** @aiPurpose Compare independent legacy email projections with native proof storage and signing on real D1. */
import { signJWT, verifyJWT } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { createApplicationAuthEmailProofs } from "@xsaas/saas-server/composition/identity/email-proofs.ts";
import { createAuthEmailProofAuthority } from "@xsaas/saas-server/composition/identity/proof-authority.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { authVerificationTable, userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { AuthEmailProofs } from "@xsaas/saas-server/modules/identity/auth/index.ts";

const EXPIRY = new Date(Math.floor(Date.now() / 1000) * 1000 + 60_000);

test("read-only proof authority validates the native storage schema without creating a session", async () => {
  const db = getDB();
  const avatar = "https://images.example.test/proof-avatar.png";
  const [user] = await db.insert(userTable).values({ email: `mapping-${crypto.randomUUID()}@example.test`, avatar }).returning();
  const native = await createApplicationAuth().$context;
  const errors = vi.spyOn(console, "error");
  try {
    const proof = await createAuthEmailProofAuthority({ db, secret: native.secret });
    expect(await proof.internalAdapter.findVerificationValue(`missing-${crypto.randomUUID()}`)).toBeNull();
    expect(errors).not.toHaveBeenCalled();
    expect(await db.query.userTable.findFirst({ where: { id: user.id } })).toMatchObject({ avatar });
    expect(await db.query.authSessionTable.findMany({ where: { userId: user.id } })).toEqual([]);
  } finally {
    errors.mockRestore();
  }
});

test("reads native hashed reset proofs without consuming them or creating a session", async () => {
  const db = getDB();
  const [user] = await db.insert(userTable).values({ email: `proof-${crypto.randomUUID()}@example.test`, emailVerified: true }).returning();
  const native = await createApplicationAuth().$context;
  const token = crypto.randomUUID();
  const identifier = `reset-password:${token}`;
  await native.internalAdapter.createVerificationValue({ identifier, value: user.id, expiresAt: EXPIRY });
  const before = await db.select().from(authVerificationTable).where(eq(authVerificationTable.value, user.id));
  expect(before).toHaveLength(1);
  expect(before[0].identifier).not.toBe(identifier);
  const payload = resetPayload({ email: user.email!, token });

  await expect(createApplicationAuthEmailProofs().legacyContentExpiry({ payload })).resolves.toBe(EXPIRY.toISOString());
  expect(await db.select().from(authVerificationTable).where(eq(authVerificationTable.value, user.id))).toEqual(before);
  expect(await db.query.authSessionTable.findMany({ where: { userId: user.id } })).toEqual([]);
  expect(await native.internalAdapter.consumeVerificationValue(identifier)).toMatchObject({ value: user.id });
  await expect(createApplicationAuthEmailProofs().legacyContentExpiry({ payload })).resolves.toBeNull();
});

test("retains native plain-identifier fallback for legacy reset proofs and current eligibility", async () => {
  const db = getDB();
  const [user] = await db.insert(userTable).values({ email: `legacy-${crypto.randomUUID()}@example.test`, emailVerified: true }).returning();
  const token = crypto.randomUUID();
  await db.insert(authVerificationTable).values({ identifier: `reset-password:${token}`, value: user.id, expiresAt: EXPIRY });
  const payload = resetPayload({ email: user.email!, token });
  await expect(createApplicationAuthEmailProofs().legacyContentExpiry({ payload })).resolves.toBe(EXPIRY.toISOString());
  await expect(createApplicationAuthEmailProofs().legacyContentExpiry({ payload: { ...payload, to: "other@example.test" } })).resolves.toBeNull();
  await db.update(userTable).set({ bannedAt: new Date() }).where(eq(userTable.id, user.id));
  await expect(createApplicationAuthEmailProofs().legacyContentExpiry({ payload })).resolves.toBeNull();
});

test("verifies native JWT signature and original expiry without verifying the account", async () => {
  const db = getDB();
  const [user] = await db.insert(userTable).values({ email: `verify-${crypto.randomUUID()}@example.test`, emailVerified: false }).returning();
  const native = await createApplicationAuth().$context;
  const token = await signJWT({ email: user.email }, native.secret, 60);
  const signed = await verifyJWT<{ exp: number }>(token, native.secret);
  const payload = { to: user.email!, template: "email-verification", locale: DEFAULT_LOCALE, data: { verificationToken: token, username: "Recipient" } } as const;
  await expect(createApplicationAuthEmailProofs().legacyContentExpiry({ payload })).resolves.toBe(new Date(signed!.exp * 1000).toISOString());
  expect((await db.query.userTable.findFirst({ where: { id: user.id } }))?.emailVerified).toBe(false);
  expect(await db.query.authSessionTable.findMany({ where: { userId: user.id } })).toEqual([]);
  await expect(createApplicationAuthEmailProofs().legacyContentExpiry({ payload: { ...payload, data: { ...payload.data, verificationToken: `${token}altered` } } })).resolves.toBeNull();
  await db.update(userTable).set({ emailVerified: true }).where(eq(userTable.id, user.id));
  await expect(createApplicationAuthEmailProofs().legacyContentExpiry({ payload })).resolves.toBeNull();
});

function resetPayload({ email, token }: { email: string; token: string }): Extract<Parameters<AuthEmailProofs["legacyContentExpiry"]>[0]["payload"], { template: "password-reset" }> {
  return { to: email, template: "password-reset", locale: DEFAULT_LOCALE, data: { resetToken: token, username: "Recipient" } };
}
